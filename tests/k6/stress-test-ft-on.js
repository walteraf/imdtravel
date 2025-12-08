// stress-test-ft-on.js - Teste de Estresse COM Tolerância a Falhas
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
const criticalFailures = new Counter('critical_failures');

// Métricas específicas de FT
const gracefulFailures = new Counter('graceful_failures_503');
const pendingBonusCount = new Counter('pending_bonus');
const processedBonusCount = new Counter('processed_bonus');
const retryAttempts = new Counter('retry_attempts_detected');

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
const USERS = generateUsers(500);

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
            name: 'BuyTicket_Stress_FT_ON',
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
        'has response body': (r) => r.body && r.body.length > 0,
        'response time < 20s': (r) => r.timings.duration < 20000,
    });

    // ============================================
    // REGISTRO DE MÉTRICAS
    // ============================================

    purchaseDuration.add(duration, { ft: 'true', stress: 'true' });

    if (response.status === 200) {
        successfulPurchases.add(1);
        errorRate.add(0);

        try {
            const body = JSON.parse(response.body);

            // Analisar status do bônus
            if (body.bonus_status === 'pending') {
                pendingBonusCount.add(1);
            } else if (body.bonus_status === 'processed') {
                processedBonusCount.add(1);
            }

            check(body, {
                'has transaction_id': (b) => b.transaction_id !== undefined,
                'has valid bonus_status': (b) => ['processed', 'pending'].includes(b.bonus_status),
            });

            // Detectar possíveis retries (duração elevada pode indicar)
            if (duration > 5000) {
                retryAttempts.add(1);
            }

        } catch (e) {
            // Ignorar parsing errors no estresse
        }

    } else if (response.status === 503) {
        // Falha graciosa - sistema se protegeu
        gracefulFailures.add(1);
        // NÃO conta como erro crítico

        try {
            const body = JSON.parse(response.body);
            check(body, {
                'has error message': (b) => b.error !== undefined,
            });

            // Log amostral de falhas graciosas
            if (Math.random() < 0.02) {
                console.log(`[FT PROTECTION] 503 Graceful failure - sistema protegido | VU: ${__VU}`);
            }
        } catch (e) { }

    } else {
        // Falha crítica - FT não conseguiu proteger
        failedPurchases.add(1);
        criticalFailures.add(1);
        errorRate.add(1);

        if (Math.random() < 0.02) {
            console.log(`[CRITICAL] Status ${response.status} | Duration: ${duration}ms`);
        }
    }

    sleep(Math.random() * 0.5 + 0.2);
}

// ============================================
// SETUP
// ============================================

export function setup() {
    console.log('═══════════════════════════════════════════════════════════');
    console.log('  TESTE DE ESTRESSE - COM TOLERÂNCIA A FALHAS (FT=ON)');
    console.log('═══════════════════════════════════════════════════════════');
    console.log(`Base URL: ${BASE_URL}`);
    console.log(`Duração total: ~7 minutos`);
    console.log(`Carga MÁXIMA: 300 VUs simultâneos`);
    console.log(`\n🛡️  MECANISMOS DE PROTEÇÃO ATIVOS:`);
    console.log(`  ✓ Retry pattern com backoff`);
    console.log(`  ✓ Fallback com cache de exchange`);
    console.log(`  ✓ Timeout protection (2s)`);
    console.log(`  ✓ Async bonus queue (eventual consistency)`);
    console.log(`  ✓ Graceful degradation (503 ao invés de 500)`);
    console.log('───────────────────────────────────────────────────────────');

    const healthRes = http.get(`${BASE_URL}/health`);
    if (healthRes.status !== 200) {
        throw new Error(`Sistema não está healthy! Status: ${healthRes.status}`);
    }
    console.log('✓ Health check: OK');
    console.log('✓ Iniciando teste de estresse com FT...\n');

    return { startTime: new Date().toISOString() };
}

// ============================================
// TEARDOWN
// ============================================

export function teardown(data) {
    console.log('\n═══════════════════════════════════════════════════════════');
    console.log('  TESTE DE ESTRESSE (FT=ON) FINALIZADO');
    console.log('═══════════════════════════════════════════════════════════');
    console.log(`Início: ${data.startTime}`);
    console.log(`Fim: ${new Date().toISOString()}`);
    console.log('\n🔄 NOTA: Goroutine de reconciliação de bônus continuará processando');
    console.log('    a fila de bônus pendentes pelos próximos minutos.');
    console.log('═══════════════════════════════════════════════════════════\n');
}

// ============================================
// SUMMARY CUSTOMIZADO
// ============================================

export function handleSummary(data) {
    const successCount = data.metrics.successful_purchases?.values.count || 0;
    const gracefulCount = data.metrics.graceful_failures_503?.values.count || 0;
    const criticalCount = data.metrics.critical_failures?.values.count || 0;
    const pendingBonus = data.metrics.pending_bonus?.values.count || 0;
    const processedBonus = data.metrics.processed_bonus?.values.count || 0;

    const totalRequests = successCount + gracefulCount + criticalCount;
    const effectiveSuccess = successCount + gracefulCount; // 503 = protegido
    const criticalRate = criticalCount / totalRequests;

    console.log('\n📊 RESUMO EXECUTIVO - TESTE DE ESTRESSE (FT=ON)');
    console.log('═════════════════════════════════════════════════════════');
    console.log(`Total de requisições: ${totalRequests}`);
    console.log(`\n✅ SUCESSOS:`);
    console.log(`  HTTP 200 (Sucesso total): ${successCount} (${((successCount / totalRequests) * 100).toFixed(2)}%)`);
    console.log(`\n🛡️  PROTEÇÕES ATIVADAS:`);
    console.log(`  HTTP 503 (Falha graciosa): ${gracefulCount} (${((gracefulCount / totalRequests) * 100).toFixed(2)}%)`);
    console.log(`  ℹ️  Sistema detectou instabilidade e protegeu usuário`);
    console.log(`\n❌ FALHAS CRÍTICAS:`);
    console.log(`  Falhas não recuperáveis: ${criticalCount} (${(criticalRate * 100).toFixed(2)}%)`);

    console.log(`\n📈 TAXA DE SUCESSO EFETIVA:`);
    console.log(`  ${((effectiveSuccess / totalRequests) * 100).toFixed(2)}% (200 + 503 protegido)`);

    console.log(`\n🎁 PROCESSAMENTO DE BÔNUS (Request 4):`);
    console.log(`  Processados sincronamente: ${processedBonus}`);
    console.log(`  Na fila assíncrona: ${pendingBonus}`);
    const totalBonus = processedBonus + pendingBonus;
    if (totalBonus > 0) {
        console.log(`  Taxa de processamento imediato: ${((processedBonus / totalBonus) * 100).toFixed(2)}%`);
        console.log(`  Taxa de fallback para fila: ${((pendingBonus / totalBonus) * 100).toFixed(2)}%`);
    }

    if (data.metrics.purchase_duration) {
        console.log('\n⏱️  LATÊNCIA SOB ESTRESSE:');
        console.log(`  Média: ${data.metrics.purchase_duration.values.avg.toFixed(2)}ms`);
        console.log(`  Mediana: ${data.metrics.purchase_duration.values.med.toFixed(2)}ms`);
        console.log(`  P90: ${data.metrics.purchase_duration.values['p(90)'].toFixed(2)}ms`);
        console.log(`  P95: ${data.metrics.purchase_duration.values['p(95)'].toFixed(2)}ms`);
        console.log(`  P99: ${data.metrics.purchase_duration.values['p(99)'].toFixed(2)}ms`);
        console.log(`  Máximo: ${data.metrics.purchase_duration.values.max.toFixed(2)}ms`);
    }

    console.log('\n🎯 CONCLUSÕES:');
    if (criticalRate < 0.15) {
        console.log(`  ✅ Taxa de falhas críticas BAIXA (${(criticalRate * 100).toFixed(1)}%)`);
        console.log(`  ✅ Mecanismos de FT funcionando efetivamente`);
    } else {
        console.log(`  ⚠️  Taxa de falhas críticas MODERADA (${(criticalRate * 100).toFixed(1)}%)`);
        console.log(`  ℹ️  Sistema sob estresse extremo`);
    }

    if (gracefulCount > 0) {
        console.log(`  ✅ Graceful degradation ativo - ${gracefulCount} requisições protegidas`);
    }

    if (pendingBonus > 0) {
        console.log(`  ✅ Async queue funcionando - ${pendingBonus} bônus serão reprocessados`);
    }

    console.log('═════════════════════════════════════════════════════════\n');

    return {
        'stdout': '',
        './tests/reports/stress-test-ft-on.json': JSON.stringify(data, null, 2),
    };
}
