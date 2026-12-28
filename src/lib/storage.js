import { categories } from '../data/initialData.js';

export const STORAGE_KEY = 'advirtrack-data-v1';
export const defaultSettings = { organization: 'Rede Advir', prefix: 'ADV' };

export function normalizeData(data) {
  const highestTag = Math.max(0, ...data.items.map(item => Number(item.id?.match(/^[A-Z][A-Z0-9]{0,11}-(\d+)$/)?.[1] || 0)));
  const settings = { organization: typeof data.settings?.organization === 'string' && data.settings.organization.trim() ? data.settings.organization.trim() : defaultSettings.organization, prefix: typeof data.settings?.prefix === 'string' && /^[A-Z][A-Z0-9]{0,11}$/.test(data.settings.prefix) ? data.settings.prefix : defaultSettings.prefix };
  return { ...data, settings, team: Array.isArray(data.team) ? data.team : [], nextSequence: Math.max(Number(data.nextSequence) || 1, highestTag + 1) };
}

export function loadData() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (Array.isArray(saved?.items) && Array.isArray(saved?.movements)) return normalizeData(saved);
  } catch {
    return normalizeData({ items: [], movements: [] });
  }
  return normalizeData({ items: [], movements: [] });
}

export function validateBackup(value) {
  if (value?.format === 'advirtrack-backup' && value.version !== 1) throw new Error('Esta versão do backup não é compatível.');
  const data = value?.format === 'advirtrack-backup' ? value.data : value;
  if (!data || !Array.isArray(data.items) || !Array.isArray(data.movements)) throw new Error('O arquivo não contém um inventário AdvirTrack válido.');
  if (data.nextSequence != null && (!Number.isSafeInteger(data.nextSequence) || data.nextSequence < 1 || data.nextSequence > 1000000000)) throw new Error('A sequência de tags do backup é inválida.');
  const validString = value => typeof value === 'string';
  const optionalString = value => value == null || validString(value);
  const validAudit = value => optionalString(value.registradoPorNome) && optionalString(value.registradoPorEmail) && optionalString(value.registradoPorUid) && (value.dataHora == null || (validString(value.dataHora) && !Number.isNaN(Date.parse(value.dataHora))));
  const tags = new Set();
  for (const item of data.items) {
    if (!item || !validAudit(item) || !validString(item.id) || !/^[A-Z][A-Z0-9]{0,11}-\d+$/.test(item.id) || tags.has(item.id) || !validString(item.name) || !item.name.trim() || !categories.includes(item.category) || !['Individual', 'Kit'].includes(item.type) || !['Disponível', 'Em uso', 'Manutenção'].includes(item.status) || !optionalString(item.holder) || !optionalString(item.destination) || !optionalString(item.expectedReturn) || !optionalString(item.detail) || (item.subitems != null && (!Array.isArray(item.subitems) || !item.subitems.every(validString)))) throw new Error('O backup contém um equipamento inválido ou uma tag duplicada.');
    tags.add(item.id);
  }
  for (const movement of data.movements) {
    if (!movement || !validAudit(movement) || !validString(movement.id) || !validString(movement.itemId) || !validString(movement.itemName) || !['Retirada', 'Devolução', 'Cadastro', 'Edição', 'Equipe', 'Disponibilização', 'Remoção de exemplos', 'Importação de dados', 'Restauração de backup', 'Configurações'].includes(movement.kind) || !validString(movement.person) || !validString(movement.date) || Number.isNaN(Date.parse(movement.date)) || !optionalString(movement.destination) || !optionalString(movement.expectedReturn) || !optionalString(movement.notes) || !optionalString(movement.photo) || (movement.photo && !/^data:image\/(png|jpeg|webp|gif);base64,/i.test(movement.photo))) throw new Error('O backup contém uma movimentação inválida.');
  }
  if (data.team != null && (!Array.isArray(data.team) || data.team.length > 10 || data.team.some(name => !validString(name) || !name.trim()) || new Set(data.team.map(name => name.trim().toLocaleLowerCase('pt-BR'))).size !== data.team.length)) throw new Error('A equipe do backup deve conter até 10 nomes diferentes.');
  if (data.settings != null && (!data.settings || !validString(data.settings.organization) || !data.settings.organization.trim() || data.settings.organization.trim().length > 100 || !validString(data.settings.prefix) || !/^[A-Z][A-Z0-9]{0,11}$/.test(data.settings.prefix))) throw new Error('As preferências do backup são inválidas.');
  return normalizeData({ ...data, team: data.team?.map(name => name.trim()) });
}
