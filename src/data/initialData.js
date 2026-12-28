export const categories = ['Câmera', 'Iluminação', 'Áudio', 'Transmissão/Rede', 'Cabos/Acessórios', 'Kit Completo'];

export const initialItems = [
  { id: 'ADV-001', name: 'Câmera Blackmagic 4K', category: 'Câmera', type: 'Individual', status: 'Disponível', detail: 'Blackmagic Design', createdAt: '2026-01-01T10:00:00.000Z' },
  { id: 'ADV-002', name: 'Kit de iluminação LED', category: 'Kit Completo', type: 'Kit', status: 'Em uso', holder: 'Marcos Oliveira', destination: 'Estúdio', expectedReturn: '2026-12-30', subitems: ['Painéis LED', 'Tripés', 'Fontes de alimentação'], createdAt: '2026-01-02T10:00:00.000Z' },
  { id: 'ADV-003', name: 'Microfone sem fio Rode', category: 'Áudio', type: 'Individual', status: 'Disponível', detail: 'Rode Wireless GO', createdAt: '2026-01-03T10:00:00.000Z' },
  { id: 'ADV-004', name: 'Mesa de corte ATEM Mini', category: 'Transmissão/Rede', type: 'Individual', status: 'Em uso', holder: 'Ana Costa', destination: 'Pouso Alegre', expectedReturn: '2026-12-29', createdAt: '2026-01-04T10:00:00.000Z' },
  { id: 'ADV-005', name: 'Tripé de vídeo', category: 'Cabos/Acessórios', type: 'Individual', status: 'Manutenção', detail: 'Suporte para câmera', createdAt: '2026-01-05T10:00:00.000Z' },
  { id: 'ADV-006', name: 'Kit câmera para externa', category: 'Kit Completo', type: 'Kit', status: 'Disponível', subitems: ['Câmera', 'Lente', 'Baterias', 'Carregador', 'Cartão'], createdAt: '2026-01-06T10:00:00.000Z' },
];

export const initialMovements = [
  { id: 'demo-1', itemId: 'ADV-004', itemName: 'Mesa de corte ATEM Mini', kind: 'Retirada', person: 'Ana Costa', destination: 'Pouso Alegre', date: '2026-12-26T14:20:00.000Z', expectedReturn: '2026-12-29' },
  { id: 'demo-2', itemId: 'ADV-002', itemName: 'Kit de iluminação LED', kind: 'Retirada', person: 'Marcos Oliveira', destination: 'Estúdio', date: '2026-12-25T11:30:00.000Z', expectedReturn: '2026-12-30' },
  { id: 'demo-3', itemId: 'ADV-003', itemName: 'Microfone sem fio Rode', kind: 'Devolução', person: 'Lucas Martins', destination: 'Estúdio', date: '2026-12-24T16:15:00.000Z' },
];
