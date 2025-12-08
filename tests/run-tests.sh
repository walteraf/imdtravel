#!/bin/bash

# run-tests.sh - Script de execução dos testes K6 (Linux/Mac)

set -e

# Cores para output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
MAGENTA='\033[0;35m'
NC='\033[0m' # No Color

# Configuração
BASE_URL="${BASE_URL:-http://localhost:8080}"
REPORTS_DIR="./tests/reports"
TIMESTAMP=$(date +%Y%m%d-%H%M%S)

# Banner
echo -e "${CYAN}════════════════════════════════════════════════════════════${NC}"
echo -e "${CYAN}   IMDTravel - Performance & Availability Testing Suite    ${NC}"
echo -e "${CYAN}════════════════════════════════════════════════════════════${NC}"
echo ""

# Verificar se K6 está instalado
if ! command -v k6 &>/dev/null; then
    echo -e "${RED}❌ K6 não encontrado!${NC}"
    echo ""
    echo "Instale o K6:"
    echo "  macOS:   brew install k6"
    echo "  Linux:   https://k6.io/docs/getting-started/installation/"
    echo ""
    exit 1
fi

echo -e "${GREEN}✓ K6 encontrado: $(k6 version)${NC}"

# Verificar se o sistema está rodando
echo -e "\n${BLUE}Verificando sistema IMDTravel...${NC}"
if ! curl -s "${BASE_URL}/health" >/dev/null; then
    echo -e "${RED}❌ Sistema IMDTravel não está rodando em ${BASE_URL}${NC}"
    echo ""
    echo "Execute primeiro:"
    echo "  docker compose up -d"
    echo ""
    exit 1
fi

echo -e "${GREEN}✓ Sistema está online (${BASE_URL})${NC}"

# Criar diretório de reports
mkdir -p "${REPORTS_DIR}"

# Função para executar teste
run_test() {
    local test_file=$1
    local output_file=$2
    local test_name=$3
    
    echo -e "\n${MAGENTA}════════════════════════════════════════════════════════════${NC}"
    echo -e "${MAGENTA}  📊 Executando: ${test_name}${NC}"
    echo -e "${MAGENTA}════════════════════════════════════════════════════════════${NC}\n"
    
    # Executar teste e salvar summary
    k6 run \
        -e BASE_URL="${BASE_URL}" \
        --summary-export="${output_file}" \
        "${test_file}"
    
    # Verificar se arquivo foi gerado
    echo ""
    if [ -f "${output_file}" ]; then
        echo -e "${GREEN}✓ Relatório JSON salvo: ${output_file}${NC}"
        echo -e "${CYAN}  Tamanho: $(du -h "${output_file}" | cut -f1)${NC}"
    else
        echo -e "${RED}⚠️  Erro: Relatório não foi gerado em ${output_file}${NC}"
    fi
}

# Menu de seleção
echo ""
echo -e "${CYAN}Selecione o teste a executar:${NC}"
echo ""
echo -e "  ${YELLOW}TESTES DE CARGA (Load Testing)${NC}"
echo "  1) Teste de Carga SEM Tolerância a Falhas (~6 min)"
echo "  2) Teste de Carga COM Tolerância a Falhas (~6 min)"
echo ""
echo -e "  ${YELLOW}TESTES DE ESTRESSE (Stress Testing)${NC}"
echo "  3) Teste de Estresse SEM Tolerância a Falhas (~7 min)"
echo "  4) Teste de Estresse COM Tolerância a Falhas (~7 min)"
echo ""
echo -e "  ${YELLOW}TESTE DE DISPONIBILIDADE${NC}"
echo "  5) Teste de Disponibilidade (15 minutos)"
echo ""
echo -e "  ${YELLOW}EXECUÇÃO EM LOTE${NC}"
echo "  6) Executar TODOS os testes de carga e estresse (sequencial, ~26 min)"
echo ""
echo "  0) Sair"
echo ""
read -p "Opção: " option

case $option in
1)
    echo -e "\n${BLUE}═══════════════════════════════════════════════════════════${NC}"
    echo -e "${BLUE}  TESTE DE CARGA (SEM FT)${NC}"
    echo -e "${BLUE}═══════════════════════════════════════════════════════════${NC}\n"

    run_test \
        "tests/k6/load-test-ft-off.js" \
        "${REPORTS_DIR}/load-test-ft-off-${TIMESTAMP}.json" \
        "Load Test FT OFF"

    echo -e "\n${GREEN}✓ Teste concluído!${NC}"
    ;;

2)
    echo -e "\n${BLUE}═══════════════════════════════════════════════════════════${NC}"
    echo -e "${BLUE}  TESTE DE CARGA (COM FT)${NC}"
    echo -e "${BLUE}═══════════════════════════════════════════════════════════${NC}\n"

    run_test \
        "tests/k6/load-test-ft-on.js" \
        "${REPORTS_DIR}/load-test-ft-on-${TIMESTAMP}.json" \
        "Load Test FT ON"

    echo -e "\n${GREEN}✓ Teste concluído!${NC}"
    ;;

3)
    echo -e "\n${BLUE}═══════════════════════════════════════════════════════════${NC}"
    echo -e "${BLUE}  TESTE DE ESTRESSE (SEM FT)${NC}"
    echo -e "${BLUE}═══════════════════════════════════════════════════════════${NC}\n"
    echo -e "${YELLOW}⚠️  ATENÇÃO: Este teste irá sobrecarregar o sistema!${NC}\n"

    run_test \
        "tests/k6/stress-test-ft-off.js" \
        "${REPORTS_DIR}/stress-test-ft-off-${TIMESTAMP}.json" \
        "Stress Test FT OFF"

    echo -e "\n${GREEN}✓ Teste concluído!${NC}"
    echo -e "${YELLOW}⚠️  Aguarde 2-3 minutos antes de executar outro teste.${NC}"
    ;;

4)
    echo -e "\n${BLUE}═══════════════════════════════════════════════════════════${NC}"
    echo -e "${BLUE}  TESTE DE ESTRESSE (COM FT)${NC}"
    echo -e "${BLUE}═══════════════════════════════════════════════════════════${NC}\n"
    echo -e "${YELLOW}⚠️  ATENÇÃO: Este teste irá sobrecarregar o sistema!${NC}\n"

    run_test \
        "tests/k6/stress-test-ft-on.js" \
        "${REPORTS_DIR}/stress-test-ft-on-${TIMESTAMP}.json" \
        "Stress Test FT ON"

    echo -e "\n${GREEN}✓ Teste concluído!${NC}"
    echo -e "${YELLOW}⚠️  Aguarde 2-3 minutos antes de executar outro teste.${NC}"
    ;;

5)
    echo -e "\n${BLUE}═══════════════════════════════════════════════════════════${NC}"
    echo -e "${BLUE}  TESTE DE DISPONIBILIDADE (15 minutos)${NC}"
    echo -e "${BLUE}═══════════════════════════════════════════════════════════${NC}\n"
    echo -e "${YELLOW}⏱️  Este teste levará 15 minutos para ser concluído.${NC}\n"

    run_test \
        "tests/k6/availability-test.js" \
        "${REPORTS_DIR}/availability-test-${TIMESTAMP}.json" \
        "Availability Test"

    echo -e "\n${GREEN}✓ Teste concluído!${NC}"
    ;;

6)
    echo -e "\n${BLUE}═══════════════════════════════════════════════════════════${NC}"
    echo -e "${BLUE}  EXECUTANDO TODOS OS TESTES (Sequencial)${NC}"
    echo -e "${BLUE}═══════════════════════════════════════════════════════════${NC}\n"
    echo -e "${YELLOW}⏱️  Duração estimada: ~26 minutos${NC}"
    echo -e "${YELLOW}⚠️  O teste de disponibilidade (20 min) NÃO será executado.${NC}\n"

    # Teste 1: Load FT OFF
    echo -e "\n${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
    echo -e "${CYAN}[1/4] Teste de Carga SEM FT${NC}"
    echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
    run_test \
        "tests/k6/load-test-ft-off.js" \
        "${REPORTS_DIR}/load-test-ft-off-${TIMESTAMP}.json" \
        "Load Test FT OFF"

    echo -e "\n${CYAN}⏸️  Aguardando 60s para recuperação do sistema...${NC}"
    sleep 60

    # Teste 2: Load FT ON
    echo -e "\n${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
    echo -e "${CYAN}[2/4] Teste de Carga COM FT${NC}"
    echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
    run_test \
        "tests/k6/load-test-ft-on.js" \
        "${REPORTS_DIR}/load-test-ft-on-${TIMESTAMP}.json" \
        "Load Test FT ON"

    echo -e "\n${CYAN}⏸️  Aguardando 120s para recuperação do sistema...${NC}"
    sleep 120

    # Teste 3: Stress FT OFF
    echo -e "\n${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
    echo -e "${CYAN}[3/4] Teste de Estresse SEM FT${NC}"
    echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
    run_test \
        "tests/k6/stress-test-ft-off.js" \
        "${REPORTS_DIR}/stress-test-ft-off-${TIMESTAMP}.json" \
        "Stress Test FT OFF"

    echo -e "\n${CYAN}⏸️  Aguardando 180s para recuperação do sistema...${NC}"
    sleep 180

    # Teste 4: Stress FT ON
    echo -e "\n${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
    echo -e "${CYAN}[4/4] Teste de Estresse COM FT${NC}"
    echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
    run_test \
        "tests/k6/stress-test-ft-on.js" \
        "${REPORTS_DIR}/stress-test-ft-on-${TIMESTAMP}.json" \
        "Stress Test FT ON"

    echo -e "\n${GREEN}════════════════════════════════════════════════════════════${NC}"
    echo -e "${GREEN}  ✓ TODOS OS TESTES CONCLUÍDOS!${NC}"
    echo -e "${GREEN}════════════════════════════════════════════════════════════${NC}"
    echo -e "\n${CYAN}📁 Relatórios salvos em: ${REPORTS_DIR}/${NC}"
    echo -e "${CYAN}🕐 Timestamp: ${TIMESTAMP}${NC}"
    echo -e "\n${YELLOW}Arquivos gerados:${NC}"
    echo -e "  • load-test-ft-off-${TIMESTAMP}.json"
    echo -e "  • load-test-ft-on-${TIMESTAMP}.json"
    echo -e "  • stress-test-ft-off-${TIMESTAMP}.json"
    echo -e "  • stress-test-ft-on-${TIMESTAMP}.json\n"
    ;;

0)
    echo -e "\n${BLUE}Saindo...${NC}\n"
    exit 0
    ;;

*)
    echo -e "\n${RED}❌ Opção inválida!${NC}\n"
    exit 1
    ;;
esac

echo ""
echo -e "${CYAN}════════════════════════════════════════════════════════════${NC}"
echo -e "${GREEN}✓ Execução finalizada com sucesso!${NC}"
echo -e "${CYAN}════════════════════════════════════════════════════════════${NC}"
echo -e "\n${MAGENTA}📊 PRÓXIMOS PASSOS:${NC}"
echo -e "${YELLOW}   1. Analise os arquivos JSON em ${REPORTS_DIR}/${NC}"
echo -e "${YELLOW}   2. Use jq para extrair métricas específicas${NC}"
echo -e "${YELLOW}   3. Compare resultados FT OFF vs FT ON${NC}"
echo -e "${YELLOW}   4. Preencha o relatório com os dados coletados${NC}"
echo -e "\n${MAGENTA}🔍 Comandos úteis:${NC}"
echo -e "${CYAN}   # Ver estrutura do JSON${NC}"
echo -e "   jq '.' ${REPORTS_DIR}/load-test-ft-off-${TIMESTAMP}.json | less"
echo -e "\n${CYAN}   # Extrair P95 de todos os testes${NC}"
echo -e "   jq -r '.metrics.http_req_duration.values.\"p(95)\"' ${REPORTS_DIR}/*-${TIMESTAMP}.json"
echo -e "\n${CYAN}   # Ver métricas customizadas${NC}"
echo -e "   jq '.metrics | keys' ${REPORTS_DIR}/load-test-ft-on-${TIMESTAMP}.json"
echo ""
