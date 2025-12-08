// stress-test-ft-off.js - Teste de Estresse SEM Tolerância a Falhas
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend, Counter } from 'k6/metrics';
import { AVAILABLE_FLIGHTS, generateUsers, getRandomElement } from './utils.js';

// ============================================
// CONFIGURAÇÃO DE MÉTRICAS CUSTOMIZADAS
// ============================================

const errorRate = new Rate('error_rate');
const purchaseDuration = new Trend('purchase_duration');
const successfulPurchases = new Counter('successful_purchases');
const failedPurchases = new Counter('failed_purchases');
const status200Count = new Counter('status_200');
const status500Count = new Counter('status_500');
const status503Count = new Counter('status_503');
const timeoutCount = new Counter('timeout_errors');
const connectionErrors = new Counter('connection_errors');

// ============================================
// CONFIGURAÇÃO DO TESTE DE ESTRESSE
// ============================================

export const options = {
    stages: [
        { duration: '45s', target: 50 },   // 0 → 50 VUs
        { duration: '1m', target: 100 },   // 50 → 100 VUs
        { duration: '1m', target: 200 },   // 100 → 200 VUs
        { duration: '1m', target: 300 },   // 200 → 300 VUs (rampa agressiva OK no estresse)
        { duration: '90s', target: 300 },  // Sustentação no pico (1.5 min é suficiente)
        { duration: '1m', target: 100 },   // Recuperação rápida
        { duration: '45s', target: 0 },    // Finalização
    ],
    summaryTrendStats: ['min', 'avg', 'med', 'max', 'p(90)', 'p(95)', 'p(99)'],
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8080';
const USERS = generateUsers(500); // Mais usuários para estresse

// ============================================
// FUNÇÃO PRINCIPAL DE TESTE
// ============================================

export default function () {
    const flightData = getRandomElement(AVAILABLE_FLIGHTS);
    const user = getRandomElement(USERS);

    const payload = JSON.stringify({
        flight: flightData.flight,
        day: flightData.day,
        user: user,
        ft: false  // SEM tolerância a falhas
    });

    const params = {
        headers: {
            'Content-Type': 'application/json',
        },
        tags: {
            name: 'BuyTicket_Stress_FT_OFF',
            ft: 'false'
        },
        timeout: '30s',
    };

    const startTime = new Date().getTime();
    let response;

    try {
        response = http.post(`${BASE_URL}/buyTicket`, payload, params);
    } catch (error) {
        connectionErrors.add(1);
        failedPurchases.add(1);
        errorRate.add(1);
        console.error(`[CONNECTION ERROR] ${error}`);
        sleep(0.5);
        return;
    }

    const duration = new Date().getTime() - startTime;

    // ============================================
    // VALIDAÇÕES E CHECKS
    // ============================================

    const checksResult = check(response, {
        'status is not 0': (r) => r.status !== 0,
        'has response': (r) => r.body !== null && r.body !== undefined,
    });

    // ============================================
    // REGISTRO DE MÉTRICAS
    // ============================================

    purchaseDuration.add(duration, { ft: 'false', stress: 'true' });

    if (response.status === 200) {
        successfulPurchases.add(1);
        status200Count.add(1);
        errorRate.add(0);

        try {
            const body = JSON.parse(response.body);
            check(body, {
                'has transaction_id': (b) => b.transaction_id !== undefined,
            });
        } catch (e) {
            // Ignorar erros de parsing no estresse
        }

    } else if (response.status === 0) {
        timeoutCount.add(1);
        failedPurchases.add(1);
        errorRate.add(1);

    } else if (response.status === 500) {
        status500Count.add(1);
        failedPurchases.add(1);
        errorRate.add(1);

    } else if (response.status === 503) {
        status503Count.add(1);
        failedPurchases.add(1);
        errorRate.add(1);

    } else {
        failedPurchases.add(1);
        errorRate.add(1);
    }

    // Log apenas de amostras (1% dos erros)
    if (response.status >= 500 && Math.random() < 0.01) {
        console.log(`[ERROR SAMPLE] Status: ${response.status} | VUs ativos: ~${__VU} | Duration: ${duration}ms`);
    }

    // Think time reduzido para maior pressão
    sleep(Math.random() * 0.5 + 0.2); // 0.2-0.7 segundos
}

// ============================================
// SETUP
// ============================================

export function setup() {
    console.log('═══════════════════════════════════════════════════════════');
    console.log('  TESTE DE ESTRESSE - SEM TOLERÂNCIA A FALHAS (FT=OFF)');
    console.log('═══════════════════════════════════════════════════════════');
    console.log(`Base URL: ${BASE_URL}`);
    console.log(`Duração total: ~7 minutos`);
    console.log(`Carga MÁXIMA: 300 VUs simultâneos`);
    console.log(`⚠️  ATENÇÃO: Este teste irá SOBRECARREGAR o sistema!`);
    console.log(`⚠️  Falhas massivas são ESPERADAS sem mecanismos de FT`);
    console.log('───────────────────────────────────────────────────────────');

    const healthRes = http.get(`${BASE_URL}/health`);
    if (healthRes.status !== 200) {
        throw new Error(`Sistema não está healthy antes do teste! Status: ${healthRes.status}`);
    }
    console.log('✓ Health check: OK');
    console.log('✓ Iniciando teste de estresse...\n');

    return {
        startTime: new Date().toISOString(),
        initialHealthy: true
    };
}

// ============================================
// TEARDOWN
// ============================================

export function teardown(data) {
    console.log('\n═══════════════════════════════════════════════════════════');
    console.log('  TESTE DE ESTRESSE (FT=OFF) FINALIZADO');
    console.log('═══════════════════════════════════════════════════════════');
    console.log(`Início: ${data.startTime}`);
    console.log(`Fim: ${new Date().toISOString()}`);
    console.log('⚠️  IMPORTANTE: Aguarde 2-3 minutos para o sistema se recuperar completamente.');
    console.log('═══════════════════════════════════════════════════════════\n');

    // Verificar se o sistema voltou ao normal
    console.log('Verificando recuperação do sistema...');
    sleep(5);
    const healthRes = http.get(`${BASE_URL}/health`);
    if (healthRes.status === 200) {
        console.log('✓ Sistema respondendo normalmente após o teste.\n');
    } else {
        console.log(`⚠️  Sistema ainda instável. Status health: ${healthRes.status}\n`);
    }
}

// ============================================
// SUMMARY CUSTOMIZADO
// ============================================

export function handleSummary(data) {
    const successCount = data.metrics.successful_purchases?.values.count || 0;
    const failureCount = data.metrics.failed_purchases?.values.count || 0;
    const timeouts = data.metrics.timeout_errors?.values.count || 0;
    const connErrors = data.metrics.connection_errors?.values.count || 0;
    const totalRequests = successCount + failureCount;
    const errorRateValue = data.metrics.error_rate?.values.rate || 0;

    console.log('\n📊 RESUMO EXECUTIVO - TESTE DE ESTRESSE (FT=OFF)');
    console.log('═════════════════════════════════════════════════════════');
    console.log(`Total de tentativas: ${totalRequests}`);
    console.log(`Requisições bem-sucedidas: ${successCount} (${((successCount / totalRequests) * 100).toFixed(2)}%)`);
    console.log(`Requisições falhadas: ${failureCount} (${((failureCount / totalRequests) * 100).toFixed(2)}%)`);
    console.log(`Taxa de erro geral: ${(errorRateValue * 100).toFixed(2)}%`);

    console.log(`\n❌ TIPOS DE FALHA:`);
    console.log(`  HTTP 500 (Internal Error): ${data.metrics.status_500?.values.count || 0}`);
    console.log(`  HTTP 503 (Service Unavailable): ${data.metrics.status_503?.values.count || 0}`);
    console.log(`  Timeouts (30s): ${timeouts}`);
    console.log(`  Erros de conexão: ${connErrors}`);

    if (data.metrics.purchase_duration) {
        console.log('\n⏱️  LATÊNCIA SOB ESTRESSE:');
        console.log(`  Média: ${data.metrics.purchase_duration.values.avg.toFixed(2)}ms`);
        console.log(`  Mediana: ${data.metrics.purchase_duration.values.med.toFixed(2)}ms`);
        console.log(`  P90: ${data.metrics.purchase_duration.values['p(90)'].toFixed(2)}ms`);
        console.log(`  P95: ${data.metrics.purchase_duration.values['p(95)'].toFixed(2)}ms`);
        console.log(`  P99: ${data.metrics.purchase_duration.values['p(99)'].toFixed(2)}ms`);
        console.log(`  Máximo: ${data.metrics.purchase_duration.values.max.toFixed(2)}ms`);
    }

    console.log('\n🔍 ANÁLISE:');
    if (errorRateValue > 0.3) {
        console.log(`  ⚠️  Taxa de erro ALTA (${(errorRateValue * 100).toFixed(1)}%) - esperado sem FT`);
        console.log(`  ℹ️  Sistema não possui mecanismos de proteção contra sobrecarga`);
    }
    if (timeouts > totalRequests * 0.1) {
        console.log(`  ⚠️  Muitos timeouts (${timeouts}) indicam saturação do sistema`);
    }

    console.log('═════════════════════════════════════════════════════════\n');

    return {
        'stdout': '',
        './tests/reports/stress-test-ft-off.json': JSON.stringify(data, null, 2),
    };
}
