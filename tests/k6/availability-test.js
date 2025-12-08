// availability-test.js - Teste de Disponibilidade (30 minutos)
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter, Gauge, Trend } from 'k6/metrics';
import { AVAILABLE_FLIGHTS, generateUsers, getRandomElement } from './utils.js';

// ============================================
// MÉTRICAS DE DISPONIBILIDADE
// ============================================

const uptimeSeconds = new Counter('uptime_seconds');
const downtimeSeconds = new Counter('downtime_seconds');
const recoveryTime = new Trend('recovery_time_ms');
const failureCount = new Counter('total_failures');
const successCount = new Counter('total_successes');
const consecutiveFailures = new Counter('consecutive_failures');
const failureEvents = new Counter('failure_events'); // Número de "quebras"

// ============================================
// CONFIGURAÇÃO DO TESTE
// ============================================

export const options = {
    vus: 5, // Poucos VUs para monitoramento contínuo
    duration: '15m', // 15 minutos conforme requisito
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8080';
const USERS = generateUsers(10);

// Variáveis de estado
let isCurrentlyDown = false;
let lastFailureTime = null;
let currentConsecutiveFailures = 0;
let failureStartTime = null;

// ============================================
// FUNÇÃO PRINCIPAL DE MONITORAMENTO
// ============================================

export default function () {
    const flightData = getRandomElement(AVAILABLE_FLIGHTS);
    const user = getRandomElement(USERS);

    const payload = JSON.stringify({
        flight: flightData.flight,
        day: flightData.day,
        user: user,
        ft: true // Sempre com FT para medir disponibilidade real
    });

    const params = {
        headers: { 'Content-Type': 'application/json' },
        timeout: '10s',
        tags: { name: 'Availability_Monitor' }
    };

    const startTime = new Date().getTime();
    let response;
    let isSuccess = false;

    try {
        response = http.post(`${BASE_URL}/buyTicket`, payload, params);

        // Considera sucesso: 200 (OK) ou 503 (falha graciosa = sistema protegido)
        isSuccess = (response.status === 200 || response.status === 503);

        check(response, {
            'service is available': (r) => r.status === 200 || r.status === 503,
            'response received': (r) => r.body !== null,
        });

    } catch (error) {
        isSuccess = false;
        console.log(`[AVAILABILITY] Connection error at ${new Date().toISOString()}: ${error}`);
    }

    // ============================================
    // CÁLCULO DE MÉTRICAS DE DISPONIBILIDADE
    // ============================================

    if (isSuccess) {
        successCount.add(1);
        uptimeSeconds.add(1); // 1 segundo de uptime

        // Se estava down, sistema recuperou
        if (isCurrentlyDown && lastFailureTime) {
            const recoveryDuration = new Date().getTime() - lastFailureTime;
            const downtimeDuration = new Date().getTime() - failureStartTime;

            recoveryTime.add(recoveryDuration);

            console.log(`[RECOVERY] Sistema recuperado após ${(downtimeDuration / 1000).toFixed(1)}s de downtime`);
            console.log(`           Falhas consecutivas: ${currentConsecutiveFailures}`);
            console.log(`           Tempo desde primeira falha: ${(recoveryDuration / 1000).toFixed(1)}s`);

            isCurrentlyDown = false;
            currentConsecutiveFailures = 0;
            failureStartTime = null;
        }

    } else {
        failureCount.add(1);
        downtimeSeconds.add(1); // 1 segundo de downtime
        currentConsecutiveFailures++;
        consecutiveFailures.add(1);

        if (!isCurrentlyDown) {
            // Nova falha detectada
            failureEvents.add(1);
            lastFailureTime = new Date().getTime();
            failureStartTime = new Date().getTime();
            isCurrentlyDown = true;

            const status = response ? response.status : 'CONNECTION_ERROR';
            console.log(`[FAILURE DETECTED] Status: ${status} at ${new Date().toISOString()}`);
        }
    }

    sleep(1); // Verificar a cada 1 segundo
}

// ============================================
// SETUP
// ============================================

export function setup() {
    console.log('═══════════════════════════════════════════════════════════');
    console.log('  TESTE DE DISPONIBILIDADE - 15 MINUTOS');
    console.log('═══════════════════════════════════════════════════════════');
    console.log(`Base URL: ${BASE_URL}`);
    console.log(`Duração: 15 minutos (1800 segundos)`);
    console.log(`VUs: 5 (monitoramento contínuo)`);
    console.log(`Intervalo de verificação: 1 segundo`);
    console.log(`\n📊 MÉTRICAS QUE SERÃO CALCULADAS:`);
    console.log(`  • Uptime / Downtime (segundos)`);
    console.log(`  • Disponibilidade (%) = (Uptime / Total) × 100`);
    console.log(`  • MTBF (Mean Time Between Failures)`);
    console.log(`  • MTTR (Mean Time To Recovery)`);
    console.log(`  • Número total de eventos de falha`);
    console.log(`\n🎯 THRESHOLD: Disponibilidade > 99% (SLA)`);
    console.log('───────────────────────────────────────────────────────────');

    const healthRes = http.get(`${BASE_URL}/health`);
    if (healthRes.status !== 200) {
        throw new Error(`Sistema não está healthy! Status: ${healthRes.status}`);
    }
    console.log('✓ Health check: OK');
    console.log('✓ Iniciando monitoramento de disponibilidade...\n');

    return {
        startTime: new Date().toISOString(),
        startTimestamp: new Date().getTime()
    };
}

// ============================================
// TEARDOWN
// ============================================

export function teardown(data) {
    console.log('\n═══════════════════════════════════════════════════════════');
    console.log('  TESTE DE DISPONIBILIDADE FINALIZADO');
    console.log('═══════════════════════════════════════════════════════════');
    console.log(`Início: ${data.startTime}`);
    console.log(`Fim: ${new Date().toISOString()}`);

    const durationMs = new Date().getTime() - data.startTimestamp;
    console.log(`Duração real: ${(durationMs / 60000).toFixed(2)} minutos`);
    console.log('═══════════════════════════════════════════════════════════\n');
}

// ============================================
// SUMMARY CUSTOMIZADO
// ============================================

export function handleSummary(data) {
    const uptimeSec = data.metrics.uptime_seconds?.values.count || 0;
    const downtimeSec = data.metrics.downtime_seconds?.values.count || 0;
    const totalSeconds = uptimeSec + downtimeSec;
    const availability = (uptimeSec / totalSeconds) * 100;

    const totalFailures = data.metrics.total_failures?.values.count || 0;
    const totalSuccesses = data.metrics.total_successes?.values.count || 0;
    const failureEventsCount = data.metrics.failure_events?.values.count || 0;

    // Calcular MTBF (Mean Time Between Failures)
    let mtbf = 0;
    if (failureEventsCount > 0) {
        mtbf = (totalSeconds / failureEventsCount);
    }

    // Calcular MTTR (Mean Time To Recovery)
    let mttr = 0;
    if (data.metrics.recovery_time_ms && data.metrics.recovery_time_ms.values.count > 0) {
        mttr = data.metrics.recovery_time_ms.values.avg;
    }

    console.log('\n╔═══════════════════════════════════════════════════════════╗');
    console.log('║     RELATÓRIO DE DISPONIBILIDADE - 15 MINUTOS            ║');
    console.log('╚═══════════════════════════════════════════════════════════╝');

    console.log('\n⏱️  TEMPO DE OPERAÇÃO:');
    console.log(`  Tempo total monitorado: ${totalSeconds} segundos (${(totalSeconds / 60).toFixed(2)} minutos)`);
    console.log(`  Uptime: ${uptimeSec} segundos (${(uptimeSec / 60).toFixed(2)} minutos)`);
    console.log(`  Downtime: ${downtimeSec} segundos (${(downtimeSec / 60).toFixed(2)} minutos)`);

    console.log('\n📊 DISPONIBILIDADE:');
    console.log(`  ${availability.toFixed(4)}%`);

    if (availability >= 99.9) {
        console.log(`  ✅ EXCELENTE - Três noves (99.9%)`);
    } else if (availability >= 99.0) {
        console.log(`  ✅ BOM - Dois noves (99.0%)`);
    } else if (availability >= 95.0) {
        console.log(`  ⚠️  ACEITÁVEL - Acima de 95%`);
    } else {
        console.log(`  ❌ BAIXO - Abaixo de 95%`);
    }

    console.log('\n📉 CONFIABILIDADE:');
    console.log(`  Total de requisições: ${totalSuccesses + totalFailures}`);
    console.log(`  Requisições bem-sucedidas: ${totalSuccesses}`);
    console.log(`  Requisições falhadas: ${totalFailures}`);
    console.log(`  Taxa de sucesso: ${((totalSuccesses / (totalSuccesses + totalFailures)) * 100).toFixed(2)}%`);

    console.log('\n🔧 MÉTRICAS DE MANUTENÇÃO:');
    console.log(`  Eventos de falha (quebras): ${failureEventsCount}`);
    console.log(`  MTBF (Mean Time Between Failures): ${(mtbf / 60).toFixed(2)} minutos`);

    if (mttr > 0) {
        console.log(`  MTTR (Mean Time To Recovery):`);
        console.log(`    Média: ${(mttr / 1000).toFixed(2)} segundos`);
        if (data.metrics.recovery_time_ms.values['p(95)']) {
            console.log(`    P95: ${(data.metrics.recovery_time_ms.values['p(95)'] / 1000).toFixed(2)} segundos`);
        }
        if (data.metrics.recovery_time_ms.values.max) {
            console.log(`    Máximo: ${(data.metrics.recovery_time_ms.values.max / 1000).toFixed(2)} segundos`);
        }
    } else {
        console.log(`  MTTR: N/A (nenhuma recuperação necessária)`);
    }

    console.log('\n🎯 ANÁLISE:');

    // Análise de SLA
    if (availability >= 99.0) {
        console.log(`  ✅ SLA de 99% atingido`);
    } else {
        console.log(`  ❌ SLA de 99% NÃO atingido`);
        console.log(`     Diferença: ${(99.0 - availability).toFixed(2)}% abaixo do esperado`);
    }

    // Análise de falhas
    if (failureEventsCount === 0) {
        console.log(`  ✅ Zero eventos de falha durante o período`);
    } else if (failureEventsCount < 5) {
        console.log(`  ✅ Poucas falhas (${failureEventsCount}) - sistema estável`);
    } else {
        console.log(`  ⚠️  Múltiplas falhas (${failureEventsCount}) detectadas`);
    }

    // Análise de recuperação
    if (mttr > 0 && mttr < 5000) {
        console.log(`  ✅ Recuperação rápida (MTTR < 5s)`);
    } else if (mttr >= 5000 && mttr < 10000) {
        console.log(`  ⚠️  Recuperação moderada (MTTR entre 5-10s)`);
    } else if (mttr >= 10000) {
        console.log(`  ❌ Recuperação lenta (MTTR > 10s)`);
    }

    console.log('\n═══════════════════════════════════════════════════════════\n');

    // Salvar relatório detalhado
    const report = {
        test_info: {
            duration_minutes: totalSeconds / 60,
            start_time: data.root_group.checks[0]?.passes > 0 ? new Date().toISOString() : 'N/A'
        },
        availability: {
            percentage: availability,
            uptime_seconds: uptimeSec,
            downtime_seconds: downtimeSec,
            total_seconds: totalSeconds
        },
        reliability: {
            total_requests: totalSuccesses + totalFailures,
            successful_requests: totalSuccesses,
            failed_requests: totalFailures,
            success_rate: (totalSuccesses / (totalSuccesses + totalFailures)) * 100
        },
        maintenance: {
            failure_events: failureEventsCount,
            mtbf_seconds: mtbf,
            mttr_milliseconds: mttr,
            mttr_seconds: mttr / 1000
        },
        sla: {
            target: 99.0,
            achieved: availability >= 99.0,
            difference: availability - 99.0
        },
        raw_metrics: data.metrics
    };

    return {
        'stdout': '',
        './tests/reports/availability-test.json': JSON.stringify(report, null, 2),
    };
}
