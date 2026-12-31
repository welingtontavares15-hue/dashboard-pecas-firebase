const fs = require('fs');
const path = require('path');

const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const KEY = 'diversey_solicitacoes';
const A = { id: 'A', numero: 'REQ-1', status: 'pendente' };
const B = { id: 'B', numero: 'REQ-2', status: 'pendente' };

describe('salvamento parcial não apaga registros de outros aparelhos', () => {
    let storage;
    let set;
    let remove;

    beforeEach(() => {
        set = jest.fn().mockResolvedValue();
        remove = jest.fn().mockResolvedValue();
        global.window.firebaseModules = { set, remove };
        global.FirebaseInit = { getRef: (value) => value };
        global.DataManager = { _sessionCache: { [KEY]: [A, B] } };
        storage = new Function(`${read('js/storage.js')}; return CloudStorage;`)();
        storage.logSyncEvent = jest.fn();
    });

    afterEach(() => {
        delete global.DataManager;
    });

    test('changedIds sem removedIds não remove nada', async () => {
        await storage.saveRecordCollection(KEY, [{ ...A, status: 'aprovada' }], { changedIds: ['A'] }, 'op');
        expect(set).toHaveBeenCalledTimes(1);
        expect(remove).not.toHaveBeenCalled();
    });

    test('exclusão explícita continua funcionando', async () => {
        await storage.saveRecordCollection(KEY, [A], { removedIds: ['B'] }, 'op');
        expect(remove).toHaveBeenCalledWith(`data/${KEY}/B`);
    });

    test('lista completa sem changedIds continua excluindo os omitidos', async () => {
        await storage.saveRecordCollection(KEY, [A], {}, 'op');
        expect(remove).toHaveBeenCalledWith(`data/${KEY}/B`);
    });

    test('o cache mantém o registro que chegou durante o salvamento', async () => {
        const manager = new Function(`${read('js/data.js')}; return DataManager;`)();
        manager._sessionCache = { [KEY]: [A, B] };
        manager._persistCollectionToCloud = jest.fn().mockResolvedValue(true);
        manager.emitDataUpdated = jest.fn();

        await manager.persistCriticalCollection(KEY, [{ ...A, status: 'aprovada' }], { changedIds: ['A'] });

        expect(manager._sessionCache[KEY].map((item) => item.id)).toEqual(['A', 'B']);
        expect(manager._sessionCache[KEY][0].status).toBe('aprovada');
    });
});

describe('duplicar solicitação', () => {
    test('abre o formulário com os dados copiados, mesmo com openForm embrulhado', () => {
        const source = {
            id: 'A',
            cliente: 'Cliente X',
            itens: [{ codigo: 'P1', quantidade: 2, valorUnit: 10 }],
            fornecedorId: 'sup-hobart',
            total: 20
        };
        global.Auth = {
            getCurrentUser: () => ({ name: 'Tec' }),
            getRole: () => 'administrador',
            getTecnicoId: () => null,
            hasPermission: () => true
        };
        global.Utils = {
            getLocalDateString: () => '2026-01-01',
            escapeHtml: (value) => String(value ?? ''),
            formatCurrency: String,
            formatNumber: String,
            showToast: jest.fn(),
            showModal: jest.fn()
        };
        global.DataManager = { getSolicitationById: () => source, getTechnicians: () => [] };
        const module = new Function(`${read('js/solicitacoes.js')}; return Solicitacoes;`)();
        module.getRequesterName = () => 'Tec';
        const base = module.openForm.bind(module);
        module.openForm = (id = null) => base(id);

        module.duplicate('A');

        expect(module.currentSolicitation.id).toBeNull();
        expect(module.currentSolicitation.cliente).toBe('Cliente X');
        expect(module.currentSolicitation.itens).toHaveLength(1);
        expect(module.currentSolicitation.fornecedorId).toBe('sup-hobart');

        module.openForm();
        expect(module.currentSolicitation.itens).toHaveLength(0);
    });
});

describe('demais correções da revisão', () => {
    test('número da solicitação é escapado nas telas', () => {
        ['js/solicitacoes.js', 'js/aprovacoes.js', 'js/dashboard.js',
            'js/components/dashboard-modern.js', 'js/components/reports-modern.js'].forEach((file) => {
            const unescaped = read(file).split('\n')
                .filter((line) => /\$\{(sol|lastActivity)\.numero\}/.test(line))
                .filter((line) => !line.includes('excluir a solicitação'));
            expect(unescaped).toEqual([]);
        });
    });

    test('totais por fornecedor usam valorUnit', () => {
        expect(read('js/dashboard.js')).toContain('item.valorUnit ?? item.valor');
        expect(read('js/dashboard.js')).not.toContain('Number(item.valor || 0)');
    });

    test('campos de login têm 16px para evitar zoom no iPhone', () => {
        expect(read('css/login-wwm-refinement.css')).toMatch(/color: #122a45 !important;\s+font-size: 16px !important;/);
    });
});
