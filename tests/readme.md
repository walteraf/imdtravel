# 📊 Testes de Desempenho e Disponibilidade - IMDTravel

Este diretório contém a suíte completa de testes de desempenho e disponibilidade do sistema IMDTravel, implementados com [k6](https://k6.io/) (Grafana k6).

## 📁 Estrutura do Diretório

```
tests/
├── README.md                    # Este arquivo
├── run-tests.sh                 # Script principal de execução (Linux/Mac)
├── k6/                          # Scripts de teste k6
│   ├── load-test-ft-off.js     # Teste de carga SEM tolerância a falhas
│   ├── load-test-ft-on.js      # Teste de carga COM tolerância a falhas
│   ├── stress-test-ft-off.js   # Teste de estresse SEM tolerância a falhas
│   ├── stress-test-ft-on.js    # Teste de estresse COM tolerância a falhas
│   ├── availability-test.js    # Teste de disponibilidade (15 minutos)
│   └── utils.js                # Funções utilitárias compartilhadas
└── reports/                     # Relatórios JSON gerados (*.json)
```

---

## 🎯 Objetivo dos Testes

Avaliar o **desempenho** e a **disponibilidade** do endpoint `/buyTicket` do sistema IMDTravel em diferentes cenários:

1. **Com e sem tolerância a falhas** (`ft=true` vs `ft=false`)
2. **Variação de carga** (10 → 50 VUs no load test, 50 → 300 VUs no stress test)
3. **Tipos de testes**: Load Testing, Stress Testing e Availability Testing

---

## 📋 Tipos de Testes Implementados

### 1️⃣ Load Testing (Teste de Carga)

**Objetivo:** Avaliar o comportamento do sistema sob carga esperada e verificar se atende aos requisitos de desempenho.

**Perfil de Carga:**

```
0 → 10 VUs  (30s)
10 → 30 VUs (1min)
30 → 50 VUs (1min)
50 VUs      (2min - sustentação)
50 → 0 VUs  (1min)

Duração total: ~6 minutos
```

**Arquivos:**

- `k6/load-test-ft-off.js` - Sem tolerância a falhas
- `k6/load-test-ft-on.js` - Com tolerância a falhas

---

### 2️⃣ Stress Testing (Teste de Estresse)

**Objetivo:** Identificar o ponto de ruptura do sistema e avaliar como ele se comporta sob carga extrema.

**Perfil de Carga:**

```
0 → 50 VUs   (45s)
50 → 100 VUs (1min)
100 → 200 VUs (1min)
200 → 300 VUs (1min)
300 VUs       (1.5min - pico)
300 → 100 VUs (1min)
100 → 0 VUs   (45s)

Duração total: ~7 minutos
```

**Arquivos:**

- `k6/stress-test-ft-off.js` - Sem tolerância a falhas
- `k6/stress-test-ft-on.js` - Com tolerância a falhas

---

### 3️⃣ Availability Testing (Teste de Disponibilidade)

**Objetivo:** Medir a disponibilidade do sistema ao longo do tempo e calcular métricas de confiabilidade (MTBF, MTTR).

**Perfil de Carga:**

```
5 VUs constantes
Duração: 15 minutos
Verificação: a cada 1 segundo
```

**Arquivo:**

- `k6/availability-test.js`

---

## 📊 Métricas Coletadas

### Métricas de Desempenho

| Métrica | Descrição | Cálculo |
|---------|-----------|---------|
| **Latência** | Tempo de resposta da requisição | `http_req_duration` (min/avg/med/p90/p95/p99/max) |
| **Throughput** | Requisições por segundo | `http_reqs.count / tempo_total` |
| **Taxa de Erro** | Percentual de requisições falhadas | `(falhas / total) × 100` |
| **Taxa de Sucesso Efetiva** | Sucesso + Falhas graciosas (FT=ON) | `((200 + 503) / total) × 100` |

### Métricas de Disponibilidade

| Métrica | Descrição | Cálculo |
|---------|-----------|---------|
| **Disponibilidade** | Percentual de uptime | `(uptime / total_time) × 100` |
| **MTBF** | Tempo médio entre falhas | `total_time / eventos_de_falha` |
| **MTTR** | Tempo médio de recuperação | Média dos tempos de recuperação |
| **Eventos de Falha** | Número de "quebras" do sistema | Contador de transições OK→FAIL |

### Métricas Customizadas (FT=ON)

| Métrica | Descrição |
|---------|-----------|
| `pending_bonus_count` | Bônus adicionados à fila assíncrona (Request 4) |
| `processed_bonus_count` | Bônus processados sincronamente |
| `status_503_graceful` | Ativações do timeout protection (Request 3) |
| `graceful_failure_rate` | Taxa de falhas graciosas vs críticas |

---

## 🚀 Pré-requisitos

### 1. K6 Instalado

### 2. Sistema IMDTravel Rodando

Certifique-se de que o sistema está em execução:

```
# Na raiz do projeto
docker compose up -d

# Verificar se está saudável
curl http://localhost:8080/health
```

**Resposta esperada:**

```
{"status":"healthy"}
```

---

## ▶️ Como Executar os Testes

### Opção 1: Script Interativo (Recomendado)

O script `run-tests.sh` oferece um menu interativo para executar qualquer teste:

```
# Tornar o script executável (primeira vez apenas)
chmod +x tests/run-tests.sh

# Executar
./tests/run-tests.sh
```

**Menu de opções:**

```
1) Teste de Carga SEM Tolerância a Falhas (~6 min)
2) Teste de Carga COM Tolerância a Falhas (~6 min)
3) Teste de Estresse SEM Tolerância a Falhas (~7 min)
4) Teste de Estresse COM Tolerância a Falhas (~7 min)
5) Teste de Disponibilidade (15 minutos)
6) Executar TODOS os testes (sequencial, ~26 min)
0) Sair
```

---

### Opção 2: Execução Manual Individual

Execute testes específicos diretamente com k6:

#### Load Test - SEM FT

```
k6 run \
  -e BASE_URL=http://localhost:8080 \
  --summary-export=./tests/reports/load-test-ft-off.json \
  tests/k6/load-test-ft-off.js
```

#### Load Test - COM FT

```
k6 run \
  -e BASE_URL=http://localhost:8080 \
  --summary-export=./tests/reports/load-test-ft-on.json \
  tests/k6/load-test-ft-on.js
```

#### Stress Test - SEM FT

```
k6 run \
  -e BASE_URL=http://localhost:8080 \
  --summary-export=./tests/reports/stress-test-ft-off.json \
  tests/k6/stress-test-ft-off.js
```

#### Stress Test - COM FT

```
k6 run \
  -e BASE_URL=http://localhost:8080 \
  --summary-export=./tests/reports/stress-test-ft-on.json \
  tests/k6/stress-test-ft-on.js
```

#### Availability Test

```
k6 run \
  -e BASE_URL=http://localhost:8080 \
  --summary-export=./tests/reports/availability-test.json \
  tests/k6/availability-test.js
```

---

## 🔍 Interpretação dos Resultados

### Status HTTP

| Status | FT=OFF | FT=ON | Significado |
|--------|--------|-------|-------------|
| **200** | ✅ Sucesso | ✅ Sucesso total | Compra realizada com sucesso |
| **503** | ❌ Erro crítico | ⚠️ Proteção ativa | Sistema detectou instabilidade (timeout protection) |
| **500** | ❌ Erro crítico | ❌ Erro crítico | Falha não recuperável |
| **400** | ❌ Validação | ❌ Validação | Campos obrigatórios faltando |

### Taxa de Sucesso Efetiva (FT=ON)

Com tolerância a falhas, a métrica importante é:

```
Taxa de Sucesso Efetiva = (HTTP 200 + HTTP 503) / Total
```

**Por quê?** HTTP 503 indica que o sistema se protegeu graciosamente (timeout protection ativo), informando o usuário de forma clara. Não é uma falha crítica.

---

## ⚠️ Importante: Pausas Entre Testes

### Após Load Test

```
# Aguardar 60 segundos para recuperação
sleep 60
```

### Após Stress Test

```
# Aguardar 2-3 minutos para recuperação completa
sleep 180
```

**Por quê?** Os testes de estresse sobrecarregam o sistema. É necessário tempo para:

- Goroutines de reconciliação processarem a fila de bônus
- Conexões TCP serem liberadas
- Estado de falhas simuladas expirarem
- Recursos do sistema (CPU/memória) retornarem ao normal

---

## 🛡️ Mecanismos de Tolerância a Falhas Testados

Os testes com `ft=true` avaliam os seguintes mecanismos:

| Request | Mecanismo | Descrição |
|---------|-----------|-----------|
| **1** (consulta voo) | **Retry Pattern** | 3 tentativas com backoff de 500ms |
| **2** (câmbio) | **Fallback com Cache** | Usa média das últimas 10 taxas se Exchange falhar |
| **3** (venda) | **Timeout Protection** | Timeout de 2s, retorna HTTP 503 se exceder |
| **4** (bônus) | **Async Queue** | Fila em memória + reconciliação a cada 10s |

---
