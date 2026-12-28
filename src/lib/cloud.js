import { collection, doc, getDocsFromServer, limit, onSnapshot, onSnapshotsInSync, query, runTransaction } from 'firebase/firestore';
import { db } from './firebase';
import { normalizeData, validateBackup } from './storage';

const equipment = collection(db, 'equipamentos');
const movements = collection(db, 'movimentacoes');
const team = collection(db, 'equipe');
const teamRef = doc(team, 'membros');
const settingsRef = doc(team, 'configuracoes');
const controlRef = doc(team, 'controle');
const maximumWrites = 480;

function stableValue(value) {
  if (Array.isArray(value)) return value.map(stableValue);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(key => [key, stableValue(value[key])]));
  return value;
}

function sameRecord(first, second) {
  return JSON.stringify(stableValue(first)) === JSON.stringify(stableValue(second));
}

function safeId(id) {
  if (typeof id !== 'string' || !id || id.includes('/') || id === '.' || id === '..' || /^__.*__$/.test(id)) throw new Error('O backup contém um identificador incompatível com o Firestore.');
  return id;
}

function checkSize(count) {
  if (count > maximumWrites) throw new Error('Há registros demais para esta operação atômica. Exporte um backup e divida a importação antes de tentar novamente.');
}

export function subscribeCloud(onData, onStatus) {
  const snapshots = {};
  const names = ['equipamentos', 'movimentacoes', 'equipe'];
  let failed = false;
  const unsubscribe = names.map(name => onSnapshot(collection(db, name), { includeMetadataChanges: true }, snapshot => {
    if (!failed) snapshots[name] = snapshot;
  }, error => {
    if (failed) return;
    failed = true;
    onStatus('error', error);
  }));
  const stopSync = onSnapshotsInSync(db, () => {
    if (failed || names.some(entry => !snapshots[entry])) return;
    const fromCache = names.some(entry => snapshots[entry].metadata.fromCache || snapshots[entry].metadata.hasPendingWrites);
    const equipmentDocs = snapshots.equipamentos.docs;
    const movementDocs = snapshots.movimentacoes.docs;
    const teamDocs = snapshots.equipe.docs;
    const members = teamDocs.find(entry => entry.id === 'membros')?.data();
    const control = teamDocs.find(entry => entry.id === 'controle')?.data();
    const data = normalizeData({
      items: equipmentDocs.map(entry => ({ ...entry.data(), id: entry.id })),
      movements: movementDocs.map(entry => ({ ...entry.data(), id: entry.id })),
      team: Array.isArray(members?.names) ? members.names : [],
      settings: teamDocs.find(entry => entry.id === 'configuracoes')?.data(),
      nextSequence: control?.nextSequence,
    });
    onData({ data, revision: control?.revision || 0, empty: !equipmentDocs.length && !movementDocs.length && !teamDocs.length, fromCache });
    onStatus(fromCache ? 'cache' : 'online');
  });
  return () => { stopSync(); unsubscribe.forEach(stop => stop()); };
}

function addAudit(transaction, kind, itemId, itemName, audit, reference = doc(movements)) {
  transaction.set(reference, { id: reference.id, itemId, itemName, kind, person: audit.registradoPorNome, date: audit.dataHora, ...audit });
}

async function mutate(revision, nextSequence, action) {
  return runTransaction(db, async transaction => {
    const controlSnapshot = await transaction.get(controlRef);
    const control = controlSnapshot.data() || {};
    if ((control.revision || 0) !== revision) throw new Error('Os dados mudaram em outro dispositivo. Aguarde a sincronização e tente novamente.');
    const outcome = await action(transaction, control);
    transaction.set(controlRef, { revision: (control.revision || 0) + 1, nextSequence: Math.max(control.nextSequence || 1, nextSequence || 1, outcome.nextSequence || 1) });
    return outcome.result;
  });
}

export async function saveEquipment(item, original, data, revision, audit) {
  return mutate(revision, data.nextSequence, async (transaction, control) => {
    if (original) {
      const reference = doc(equipment, safeId(original.id));
      const current = await transaction.get(reference);
      if (!current.exists() || !sameRecord({ ...current.data(), id: current.id }, original)) throw new Error('Este equipamento foi alterado em outro dispositivo. Feche a edição e tente novamente.');
      transaction.set(reference, { ...item, id: original.id, ...audit });
      addAudit(transaction, 'Edição', reference.id, item.name, audit);
      return { result: original.id };
    }
    let sequence = Math.max(control.nextSequence || 1, data.nextSequence || 1);
    let reference;
    let current;
    do {
      reference = doc(equipment, `${data.settings.prefix}-${String(sequence).padStart(3, '0')}`);
      current = await transaction.get(reference);
      if (current.exists()) sequence += 1;
    } while (current.exists());
    transaction.set(reference, { ...item, id: reference.id, ...audit });
    addAudit(transaction, 'Cadastro', reference.id, item.name, audit);
    return { result: reference.id, nextSequence: sequence + 1 };
  });
}

export async function saveMovement(original, movement, revision, nextSequence, audit) {
  return mutate(revision, nextSequence, async transaction => {
    const itemRef = doc(equipment, safeId(original.id));
    const movementRef = doc(movements);
    const current = await transaction.get(itemRef);
    if (!current.exists() || !sameRecord({ ...current.data(), id: current.id }, original)) throw new Error('Este equipamento foi alterado em outro dispositivo. Feche a janela e tente novamente.');
    const returning = movement.kind === 'Devolução';
    if (returning ? original.status !== 'Em uso' : original.status !== 'Disponível') throw new Error('O status do equipamento mudou. Atualize e tente novamente.');
    const updated = { ...(returning
      ? { ...original, status: movement.damaged ? 'Manutenção' : 'Disponível', holder: '', destination: '', expectedReturn: '' }
      : { ...original, status: 'Em uso', holder: movement.person, destination: movement.destination, expectedReturn: movement.expectedReturn }), ...audit };
    const savedMovement = { ...movement, id: movementRef.id, ...audit };
    transaction.set(itemRef, updated);
    transaction.set(movementRef, savedMovement);
    return { result: { item: updated, movement: savedMovement } };
  });
}

export async function saveTeam(names, data, revision, audit) {
  const changes = new Map(data.team.map((name, index) => [name, names[index]]));
  const affected = data.items.filter(item => item.status === 'Em uso' && changes.has(item.holder) && changes.get(item.holder) !== item.holder);
  checkSize(affected.length + 3);
  return mutate(revision, data.nextSequence, async transaction => {
    const currentTeam = await transaction.get(teamRef);
    const currentNames = currentTeam.exists() ? currentTeam.data().names : [];
    if (!sameRecord(currentNames, data.team)) throw new Error('A equipe foi alterada em outro dispositivo. Feche a edição e tente novamente.');
    const currentItems = await Promise.all(affected.map(item => transaction.get(doc(equipment, safeId(item.id)))));
    if (currentItems.some((snapshot, index) => !snapshot.exists() || !sameRecord({ ...snapshot.data(), id: snapshot.id }, affected[index]))) throw new Error('Um equipamento foi alterado em outro dispositivo. Tente novamente.');
    transaction.set(teamRef, { names, ...audit });
    affected.forEach(item => transaction.set(doc(equipment, item.id), { ...item, holder: changes.get(item.holder), ...audit }));
    addAudit(transaction, 'Equipe', '', 'Equipe', audit);
    return {};
  });
}

export async function saveSettings(settings, data, revision, audit) {
  return mutate(revision, data.nextSequence, async transaction => {
    const current = await transaction.get(settingsRef);
    const currentSettings = normalizeData({ items: [], movements: [], settings: current.data() }).settings;
    if (!sameRecord(currentSettings, data.settings)) throw new Error('As configurações foram alteradas em outro dispositivo. Aguarde a sincronização e tente novamente.');
    transaction.set(settingsRef, settings);
    addAudit(transaction, 'Configurações', '', 'Preferências do sistema', audit);
    return {};
  });
}

export async function releaseEquipment(item, revision, nextSequence, audit) {
  return mutate(revision, nextSequence, async transaction => {
    const reference = doc(equipment, safeId(item.id));
    const current = await transaction.get(reference);
    if (!current.exists() || !sameRecord({ ...current.data(), id: current.id }, item) || item.status !== 'Manutenção') throw new Error('Este equipamento foi alterado em outro dispositivo. Tente novamente.');
    transaction.set(reference, { ...item, status: 'Disponível', ...audit });
    addAudit(transaction, 'Disponibilização', item.id, item.name, audit);
    return {};
  });
}

export async function removeExamples(data, revision, audit) {
  const exampleItems = data.items.filter(item => item.isExample);
  const exampleIds = new Set(exampleItems.map(item => item.id));
  const exampleMovements = data.movements.filter(movement => exampleIds.has(movement.itemId));
  checkSize(exampleItems.length + exampleMovements.length + 2);
  return mutate(revision, data.nextSequence, async transaction => {
    const references = [...exampleItems.map(item => doc(equipment, safeId(item.id))), ...exampleMovements.map(movement => doc(movements, safeId(movement.id)))];
    const originals = [...exampleItems, ...exampleMovements];
    const current = await Promise.all(references.map(reference => transaction.get(reference)));
    if (current.some((snapshot, index) => !snapshot.exists() || !sameRecord({ ...snapshot.data(), id: snapshot.id }, originals[index]))) throw new Error('Os exemplos foram alterados em outro dispositivo. Tente novamente.');
    references.forEach(reference => transaction.delete(reference));
    addAudit(transaction, 'Remoção de exemplos', '', 'Dados de exemplo', audit);
    return {};
  });
}

function backupRecords(value) {
  const data = validateBackup(value);
  const movementIds = new Set();
  data.items.forEach(item => safeId(item.id));
  data.movements.forEach(movement => {
    safeId(movement.id);
    if (movementIds.has(movement.id)) throw new Error('O backup contém movimentações com identificadores duplicados.');
    movementIds.add(movement.id);
  });
  return data;
}

export async function importLocal(value, audit) {
  const existingCollections = await Promise.all([equipment, movements, team].map(reference => getDocsFromServer(query(reference, limit(1)))));
  if (existingCollections.some(snapshot => !snapshot.empty)) throw new Error('Já existem registros na nuvem. A importação local foi cancelada sem sobrescrever dados.');
  const data = backupRecords(value);
  const records = [...data.items.map(item => [doc(equipment, item.id), item]), ...data.movements.map(movement => [doc(movements, movement.id), movement]), [teamRef, { names: data.team }], [settingsRef, data.settings]];
  const auditRef = doc(movements);
  if (records.some(([reference]) => reference.path === auditRef.path)) throw new Error('Não foi possível reservar o registro de auditoria. Tente novamente.');
  checkSize(records.length + 2);
  return runTransaction(db, async transaction => {
    const control = await transaction.get(controlRef);
    if (control.exists()) throw new Error('A nuvem já recebeu dados. A importação local foi cancelada sem sobrescrever registros.');
    const existing = await Promise.all([...records.map(([reference]) => transaction.get(reference)), transaction.get(auditRef)]);
    if (existing.some(snapshot => snapshot.exists())) throw new Error('Já existem registros na nuvem. A importação local foi cancelada sem sobrescrever dados.');
    records.forEach(([reference, record]) => transaction.set(reference, record));
    addAudit(transaction, 'Importação de dados', '', 'Dados locais', audit, auditRef);
    transaction.set(controlRef, { revision: 1, nextSequence: data.nextSequence });
  });
}

export async function replaceFromBackup(value, current, revision, audit) {
  const data = backupRecords(value);
  const itemIds = new Set(data.items.map(item => item.id));
  const movementIds = new Set(data.movements.map(movement => movement.id));
  const removedItems = current.items.filter(item => !itemIds.has(item.id));
  const removedMovements = current.movements.filter(movement => !movementIds.has(movement.id));
  checkSize(data.items.length + data.movements.length + removedItems.length + removedMovements.length + 4);
  return mutate(revision, Math.max(current.nextSequence, data.nextSequence), async transaction => {
    removedItems.forEach(item => transaction.delete(doc(equipment, safeId(item.id))));
    removedMovements.forEach(movement => transaction.delete(doc(movements, safeId(movement.id))));
    data.items.forEach(item => transaction.set(doc(equipment, item.id), item));
    data.movements.forEach(movement => transaction.set(doc(movements, movement.id), movement));
    transaction.set(teamRef, { names: data.team, ...audit });
    transaction.set(settingsRef, data.settings);
    addAudit(transaction, 'Restauração de backup', '', 'Backup', audit);
    return {};
  });
}
