// load-test-ft-off.js - Teste de Carga SEM Tolerância a Falhas
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend, Counter, Gauge } from 'k6/metrics';
import { AVAILABLE_FLIGHTS, generateUsers, getRandomElement } from './utils.js';

// ============================================
// CONFIGURAÇÃO DE MÉTRICAS CUSTOMIZADAS
// ============================================

const errorRate = new Rate('error_rate');
const purchaseDuration = new Trend('purchase_duration');
const successfulPurchases = new Counter('successful_purchases');
const failedPurchases = new Counter('failed_purchases');
const status200Count = new Counter('status_200');
const status400Count = new Counter('status_400');
const status500Count = new Counter('status_500');
const status503Count = new Counter('status_503');
const timeoutCount = new Counter('timeout_errors');

// ============================================
// CONFIGURAÇÃO DO TESTE DE CARGA
// ============================================

export const options = {
    stages: [
        { duration: '30s', target: 10 },  // Rampa rápida: 0 → 10 VUs
        { duration: '1m', target: 30 },   // Rampa: 10 → 30 VUs
        { duration: '1m', target: 50 },   // Rampa: 30 → 50 VUs
        { duration: '2m', target: 50 },   // Sustentação: 50 VUs (mínimo necessário)
        { duration: '1m', target: 0 },    // Descida direta
    ],
    summaryTrendStats: ['min', 'avg', 'med', 'max', 'p(90)', 'p(95)', 'p(99)'],
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8080';
const USERS = generateUsers(100);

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
            name: 'BuyTicket_FT_OFF',
            ft: 'false'
        },
        timeout: '30s',
    };

    const startTime = new Date().getTime();
    const response = http.post(`${BASE_URL}/buyTicket`, payload, params);
    const duration = new Date().getTime() - startTime;

    // ============================================
    // VALIDAÇÕES E CHECKS
    // ============================================

    const checksResult = check(response, {
        'status is 200': (r) => r.status === 200,
        'status is not 0 (timeout)': (r) => r.status !== 0,
        'has response body': (r) => r.body && r.body.length > 0,
        'response time < 10s': (r) => r.timings.duration < 10000,
    });

    // ============================================
    // REGISTRO DE MÉTRICAS
    // ============================================

    purchaseDuration.add(duration, { ft: 'false' });
    errorRate.add(!checksResult);

    // Contadores por status HTTP
    switch (response.status) {
        case 200:
            successfulPurchases.add(1);
            status200Count.add(1);

            // Validações adicionais para 200 OK
            try {
                const body = JSON.parse(response.body);
                check(body, {
                    'has transaction_id': (b) => b.transaction_id !== undefined,
                    'has flight': (b) => b.flight !== undefined,
                    'has value_brl': (b) => b.value_brl !== undefined,
                    'bonus_status exists': (b) => b.bonus_status !== undefined,
                });
            } catch (e) {
                console.error(`Failed to parse response: ${e}`);
            }
            break;

        case 400:
            failedPurchases.add(1);
            status400Count.add(1);
            break;

        case 500:
            failedPurchases.add(1);
            status500Count.add(1);
            break;

        case 503:
            failedPurchases.add(1);
            status503Count.add(1);
            break;

        case 0:
            failedPurchases.add(1);
            timeoutCount.add(1);
            break;

        default:
            failedPurchases.add(1);
    }

    // Log de erros críticos (amostragem de 5%)
    if (response.status >= 500 && Math.random() < 0.05) {
        console.log(`[ERROR] Status ${response.status} | VU: ${__VU} | Duration: ${duration}ms | Body: ${response.body.substring(0, 100)}`);
    }

    // Think time - simula tempo entre ações do usuário
    sleep(Math.random() * 2 + 1); // 1-3 segundos
}

// ============================================
// SETUP - Executado UMA VEZ no início
// ============================================

export function setup() {
    console.log('═══════════════════════════════════════════════════════════');
    console.log('  TESTE DE CARGA - SEM TOLERÂNCIA A FALHAS (FT=OFF)');
    console.log('═══════════════════════════════════════════════════════════');
    console.log(`Base URL: ${BASE_URL}`);
    console.log(`Duração total: ~6 minutos`);
    console.log(`Carga máxima: 50 VUs simultâneos`);
    console.log(`Falhas esperadas: ALTA (sem retry, sem fallback)`);
    console.log('───────────────────────────────────────────────────────────');

    // Verificar health do sistema
    const healthRes = http.get(`${BASE_URL}/health`);
    if (healthRes.status !== 200) {
        throw new Error(`Sistema não está healthy! Status: ${healthRes.status}`);
    }
    console.log('✓ Health check: OK');
    console.log('✓ Iniciando teste...\n');

    return { startTime: new Date().toISOString() };
}

// ============================================
// TEARDOWN - Executado UMA VEZ no final
// ============================================

export function teardown(data) {
    console.log('\n═══════════════════════════════════════════════════════════');
    console.log('  TESTE DE CARGA (FT=OFF) FINALIZADO');
    console.log('═══════════════════════════════════════════════════════════');
    console.log(`Início: ${data.startTime}`);
    console.log(`Fim: ${new Date().toISOString()}`);
    console.log('Verifique as métricas detalhadas no sumário acima.');
    console.log('═══════════════════════════════════════════════════════════\n');
}

// ============================================
// SUMMARY CUSTOMIZADO
// ============================================

export function handleSummary(data) {
    const successCount = data.metrics.successful_purchases?.values.count || 0;
    const failureCount = data.metrics.failed_purchases?.values.count || 0;
    const totalRequests = successCount + failureCount;
    const errorRateValue = data.metrics.error_rate?.values.rate || 0;

    console.log('\n📊 RESUMO EXECUTIVO - TESTE DE CARGA (FT=OFF)');
    console.log('─────────────────────────────────────────────────────────');
    console.log(`Total de requisições: ${totalRequests}`);
    console.log(`Requisições bem-sucedidas: ${successCount} (${((successCount / totalRequests) * 100).toFixed(2)}%)`);
    console.log(`Requisições falhadas: ${failureCount} (${((failureCount / totalRequests) * 100).toFixed(2)}%)`);
    console.log(`Taxa de erro: ${(errorRateValue * 100).toFixed(2)}%`);

    if (data.metrics.purchase_duration) {
        console.log('\n⏱️  LATÊNCIA:');
        console.log(`  Média: ${data.metrics.purchase_duration.values.avg.toFixed(2)}ms`);
        console.log(`  Mediana: ${data.metrics.purchase_duration.values.med.toFixed(2)}ms`);
        console.log(`  P95: ${data.metrics.purchase_duration.values['p(95)'].toFixed(2)}ms`);
        console.log(`  P99: ${data.metrics.purchase_duration.values['p(99)'].toFixed(2)}ms`);
        console.log(`  Máximo: ${data.metrics.purchase_duration.values.max.toFixed(2)}ms`);
    }

    console.log('\n📈 DISTRIBUIÇÃO DE STATUS HTTP:');
    console.log(`  200 OK: ${data.metrics.status_200?.values.count || 0}`);
    console.log(`  400 Bad Request: ${data.metrics.status_400?.values.count || 0}`);
    console.log(`  500 Internal Error: ${data.metrics.status_500?.values.count || 0}`);
    console.log(`  503 Service Unavailable: ${data.metrics.status_503?.values.count || 0}`);
    console.log(`  Timeout (0): ${data.metrics.timeout_errors?.values.count || 0}`);
    console.log('─────────────────────────────────────────────────────────\n');

    return {
        'stdout': textSummary(data, { indent: ' ', enableColors: true }),
        './tests/reports/load-test-ft-off.json': JSON.stringify(data, null, 2),
    };
}

function textSummary(data, opts) {
    // K6 já fornece um summary padrão, esta função é placeholder
    return '';
}
