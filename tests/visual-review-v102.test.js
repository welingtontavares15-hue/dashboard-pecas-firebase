const fs = require('fs');
const path = require('path');

const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const luminance = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
        .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

describe('revisão visual v102', () => {
    const css = read('css/wwm-design-system.css');

    test('botões preenchidos têm contraste de pelo menos 4,5:1 com texto branco', () => {
        ['--ds-action', '--ds-action-hover'].forEach((token) => {
            const color = css.match(new RegExp(`${token}: (#[0-9a-f]{6})`))[1];
            expect(1.05 / (luminance(color) + 0.05)).toBeGreaterThanOrEqual(4.5);
        });
    });

    test('prioridade conta a espera desde a criação, não desde a meia-noite da data', () => {
        global.DataManager = { getSettings: () => ({ slaHours: 24 }) };
        global.Utils = { getHoursDiff: (from, to) => (to - from) / 36e5 };
        const module = new Function(`${read('js/aprovacoes.js')}; return Aprovacoes;`)();
        const createdAt = Date.now() - 36e5;
        const base = { total: 890, createdAt };
        const enriched = { ...base, _analysisDate: new Date(createdAt - 24 * 36e5) };
        expect(module.getSolicitationPriority(enriched)).toBe('media');
        expect(module.getSolicitationPriority(enriched)).toBe(module.getSolicitationPriority(base));
    });

    test('não oferece alternância de tema que não tem efeito', () => {
        expect(read('index.html')).not.toContain('theme-toggle');
        expect(read('js/app.js')).not.toContain('toggleTheme');
    });

    test('"Em trânsito" usa caminhão e a etapa aprovada tem um só nome', () => {
        expect(read('js/ui-modern.js')).not.toContain('fa-cart-shopping');
        ['js/solicitacoes.js', 'js/components/dashboard-wwm-v59.js', 'js/components/dashboard-focus.js']
            .forEach((file) => expect(read(file)).not.toMatch(/['>]Aprovadas['<]/));
    });

    test('lista do fornecedor não usa colunas max-content, que desalinham o cabeçalho', () => {
        const last = css.slice(css.indexOf('/* v102'));
        expect(last).toMatch(/table\.supplier-table > :is\(thead, tbody\) > tr \{\s+grid-template-columns: [^;]*px !important/);
        expect(last).not.toMatch(/grid-template-columns: [^;]*max-content/);
    });
});
