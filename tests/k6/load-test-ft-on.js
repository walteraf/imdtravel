// load-test-ft-on.js - Teste de Carga COM Tolerância a Falhas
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
const status503Count = new Counter('status_503_graceful');
const status500Count = new Counter('status_500_critical');

// Métricas específicas de Tolerância a Falhas
const pendingBonusCount = new Counter('pending_bonus_count');
const processedBonusCount = new Counter('processed_bonus_count');
const gracefulFailureRate = new Rate('graceful_failure_rate');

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
        ft: true  // COM tolerância a falhas
    });

    const params = {
        headers: {
            'Content-Type': 'application/json',
        },
        tags: {
            name: 'BuyTicket_FT_ON',
            ft: 'true'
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
        'status is 200 or 503': (r) => r.status === 200 || r.status === 503,
        'status is not 0 (timeout)': (r) => r.status !== 0,
        'has response body': (r) => r.body && r.body.length > 0,
        'response time < 15s': (r) => r.timings.duration < 15000,
    });

    // ============================================
    // REGISTRO DE MÉTRICAS
    // ============================================

    purchaseDuration.add(duration, { ft: 'true' });
    errorRate.add(!checksResult);

    // Análise detalhada por status
    if (response.status === 200) {
        successfulPurchases.add(1);
        status200Count.add(1);

        try {
            const body = JSON.parse(response.body);

            // Verificar status do bônus (métrica importante de FT)
            if (body.bonus_status === 'pending') {
                pendingBonusCount.add(1);
                console.log(`[FT] Bônus PENDENTE para user ${user} - fila assíncrona ativada`);
            } else if (body.bonus_status === 'processed') {
                processedBonusCount.add(1);
            }

            check(body, {
                'has transaction_id': (b) => b.transaction_id !== undefined,
                'has flight': (b) => b.flight !== undefined,
                'has value_brl': (b) => b.value_brl !== undefined,
                'bonus_status is valid': (b) => ['processed', 'pending'].includes(b.bonus_status),
            });

        } catch (e) {
            console.error(`Failed to parse 200 response: ${e}`);
        }

    } else if (response.status === 503) {
        // Falha graciosa - FT protegeu o sistema
        status503Count.add(1);
        gracefulFailureRate.add(1);

        try {
            const body = JSON.parse(response.body);
            check(body, {
                'has error message': (b) => b.error !== undefined,
                'error mentions instability': (b) => b.error.includes('instável') || b.error.includes('alta latência'),
            });

            if (Math.random() < 0.1) { // Log 10% das falhas graciosas
                console.log(`[FT] Falha graciosa (503): ${body.error}`);
            }
        } catch (e) {
            console.error(`Failed to parse 503 response: ${e}`);
        }

        // 503 NÃO conta como falha crítica (sistema se protegeu)

    } else {
        // Falha crítica
        failedPurchases.add(1);

        if (response.status === 500) {
            status500Count.add(1);
        }

        if (Math.random() < 0.05) {
            console.log(`[ERROR] Status ${response.status} | Duration: ${duration}ms | Body: ${response.body.substring(0, 100)}`);
        }
    }

    sleep(Math.random() * 2 + 1);
}

// ============================================
// SETUP
// ============================================

export function setup() {
    console.log('═══════════════════════════════════════════════════════════');
    console.log('  TESTE DE CARGA - COM TOLERÂNCIA A FALHAS (FT=ON)');
    console.log('═══════════════════════════════════════════════════════════');
    console.log(`Base URL: ${BASE_URL}`);
    console.log(`Duração total: ~6 minutos`);
    console.log(`Carga máxima: 50 VUs simultâneos`);
    console.log(`Mecanismos FT ativos:`);
    console.log(`  ✓ Retry com backoff (Request 1)`);
    console.log(`  ✓ Fallback com cache (Request 2)`);
    console.log(`  ✓ Timeout protection (Request 3)`);
    console.log(`  ✓ Async queue para bônus (Request 4)`);
    console.log('───────────────────────────────────────────────────────────');

    const healthRes = http.get(`${BASE_URL}/health`);
    if (healthRes.status !== 200) {
        throw new Error(`Sistema não está healthy! Status: ${healthRes.status}`);
    }
    console.log('✓ Health check: OK');
    console.log('✓ Iniciando teste...\n');

    return { startTime: new Date().toISOString() };
}

// ============================================
// TEARDOWN
// ============================================

export function teardown(data) {
    console.log('\n═══════════════════════════════════════════════════════════');
    console.log('  TESTE DE CARGA (FT=ON) FINALIZADO');
    console.log('═══════════════════════════════════════════════════════════');
    console.log(`Início: ${data.startTime}`);
    console.log(`Fim: ${new Date().toISOString()}`);
    console.log('═══════════════════════════════════════════════════════════\n');
}

// ============================================
// SUMMARY CUSTOMIZADO
// ============================================

export function handleSummary(data) {
    const successCount = data.metrics.successful_purchases?.values.count || 0;
    const failureCount = data.metrics.failed_purchases?.values.count || 0;
    const gracefulCount = data.metrics.status_503_graceful?.values.count || 0;
    const pendingBonus = data.metrics.pending_bonus_count?.values.count || 0;
    const processedBonus = data.metrics.processed_bonus_count?.values.count || 0;

    const totalRequests = successCount + failureCount + gracefulCount;
    const effectiveSuccessCount = successCount + gracefulCount; // 503 = proteção, não erro

    console.log('\n📊 RESUMO EXECUTIVO - TESTE DE CARGA (FT=ON)');
    console.log('─────────────────────────────────────────────────────────');
    console.log(`Total de requisições: ${totalRequests}`);
    console.log(`Requisições bem-sucedidas (200): ${successCount} (${((successCount / totalRequests) * 100).toFixed(2)}%)`);
    console.log(`Falhas graciosas (503): ${gracefulCount} (${((gracefulCount / totalRequests) * 100).toFixed(2)}%)`);
    console.log(`Falhas críticas (500/outros): ${failureCount} (${((failureCount / totalRequests) * 100).toFixed(2)}%)`);
    console.log(`\n🛡️  EFETIVIDADE DA TOLERÂNCIA A FALHAS:`);
    console.log(`  Taxa de sucesso efetiva: ${((effectiveSuccessCount / totalRequests) * 100).toFixed(2)}%`);
    console.log(`  (200 OK + 503 protegido)`);

    console.log(`\n🎁 STATUS DE BONIFICAÇÃO (Request 4 - Fidelity):`);
    console.log(`  Bônus processados imediatamente: ${processedBonus}`);
    console.log(`  Bônus na fila assíncrona: ${pendingBonus}`);
    if (pendingBonus > 0) {
        console.log(`  ⚠️  ${pendingBonus} bônus serão reprocessados pela goroutine de reconciliação`);
    }

    if (data.metrics.purchase_duration) {
        console.log('\n⏱️  LATÊNCIA:');
        console.log(`  Média: ${data.metrics.purchase_duration.values.avg.toFixed(2)}ms`);
        console.log(`  Mediana: ${data.metrics.purchase_duration.values.med.toFixed(2)}ms`);
        console.log(`  P95: ${data.metrics.purchase_duration.values['p(95)'].toFixed(2)}ms`);
        console.log(`  P99: ${data.metrics.purchase_duration.values['p(99)'].toFixed(2)}ms`);
        console.log(`  Máximo: ${data.metrics.purchase_duration.values.max.toFixed(2)}ms`);
    }

    console.log('─────────────────────────────────────────────────────────\n');

    return {
        'stdout': '',
        './tests/reports/load-test-ft-on.json': JSON.stringify(data, null, 2),
    };
}
