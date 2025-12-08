#!/bin/bash

# run-tests.sh - Script de execução dos testes K6 (Linux/Mac)

set -e

# Cores para output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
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

# Menu de seleção
echo ""
echo -e "${CYAN}Selecione o teste a executar:${NC}"
echo ""
echo "  ${YELLOW}TESTES DE CARGA (Load Testing)${NC}"
echo "  1) Teste de Carga SEM Tolerância a Falhas (~5 min)"
echo "  2) Teste de Carga COM Tolerância a Falhas (~5 min)"
echo ""
echo "  ${YELLOW}TESTES DE ESTRESSE (Stress Testing)${NC}"
echo "  3) Teste de Estresse SEM Tolerância a Falhas (~7 min)"
echo "  4) Teste de Estresse COM Tolerância a Falhas (~7 min)"
echo ""
echo "  ${YELLOW}TESTE DE DISPONIBILIDADE${NC}"
echo "  5) Teste de Disponibilidade (15 minutos)"
echo ""
echo "  ${YELLOW}EXECUÇÃO EM LOTE${NC}"
echo "  6) Executar TODOS os testes de carga e estresse (sequencial, ~40 min)"
echo "  7) Executar apenas comparação FT (Load FT-OFF + Load FT-ON, ~10 min)"
echo ""
echo "  0) Sair"
echo ""
read -p "Opção: " option

case $option in
1)
	echo -e "\n${BLUE}═══════════════════════════════════════════════════════════${NC}"
	echo -e "${BLUE}  Executando: TESTE DE CARGA (SEM FT)${NC}"
	echo -e "${BLUE}═══════════════════════════════════════════════════════════${NC}\n"

	k6 run \
		-e BASE_URL="${BASE_URL}" \
		--summary-export="${REPORTS_DIR}/load-test-ft-off-${TIMESTAMP}.json" \
		--out json="${REPORTS_DIR}/load-test-ft-off-${TIMESTAMP}-raw.json" \
		tests/k6/load-test-ft-off.js

	echo -e "\n${GREEN}✓ Teste concluído!${NC}"
	echo -e "Relatório salvo em: ${REPORTS_DIR}/load-test-ft-off-${TIMESTAMP}.json"
	;;

2)
	echo -e "\n${BLUE}═══════════════════════════════════════════════════════════${NC}"
	echo -e "${BLUE}  Executando: TESTE DE CARGA (COM FT)${NC}"
	echo -e "${BLUE}═══════════════════════════════════════════════════════════${NC}\n"

	k6 run \
		-e BASE_URL="${BASE_URL}" \
		--summary-export="${REPORTS_DIR}/load-test-ft-on-${TIMESTAMP}.json" \
		--out json="${REPORTS_DIR}/load-test-ft-on-${TIMESTAMP}-raw.json" \
		tests/k6/load-test-ft-on.js

	echo -e "\n${GREEN}✓ Teste concluído!${NC}"
	echo -e "Relatório salvo em: ${REPORTS_DIR}/load-test-ft-on-${TIMESTAMP}.json"
	;;

3)
	echo -e "\n${BLUE}═══════════════════════════════════════════════════════════${NC}"
	echo -e "${BLUE}  Executando: TESTE DE ESTRESSE (SEM FT)${NC}"
	echo -e "${BLUE}═══════════════════════════════════════════════════════════${NC}\n"
	echo -e "${YELLOW}⚠️  ATENÇÃO: Este teste irá sobrecarregar o sistema!${NC}\n"

	k6 run \
		-e BASE_URL="${BASE_URL}" \
		--summary-export="${REPORTS_DIR}/stress-test-ft-off-${TIMESTAMP}.json" \
		--out json="${REPORTS_DIR}/stress-test-ft-off-${TIMESTAMP}-raw.json" \
		tests/k6/stress-test-ft-off.js

	echo -e "\n${GREEN}✓ Teste concluído!${NC}"
	echo -e "Relatório salvo em: ${REPORTS_DIR}/stress-test-ft-off-${TIMESTAMP}.json"
	echo -e "\n${YELLOW}⚠️  Aguarde 2-3 minutos antes de executar outro teste.${NC}"
	;;

4)
	echo -e "\n${BLUE}═══════════════════════════════════════════════════════════${NC}"
	echo -e "${BLUE}  Executando: TESTE DE ESTRESSE (COM FT)${NC}"
	echo -e "${BLUE}═══════════════════════════════════════════════════════════${NC}\n"
	echo -e "${YELLOW}⚠️  ATENÇÃO: Este teste irá sobrecarregar o sistema!${NC}\n"

	k6 run \
		-e BASE_URL="${BASE_URL}" \
		--summary-export="${REPORTS_DIR}/stress-test-ft-on-${TIMESTAMP}.json" \
		--out json="${REPORTS_DIR}/stress-test-ft-on-${TIMESTAMP}-raw.json" \
		tests/k6/stress-test-ft-on.js

	echo -e "\n${GREEN}✓ Teste concluído!${NC}"
	echo -e "Relatório salvo em: ${REPORTS_DIR}/stress-test-ft-on-${TIMESTAMP}.json"
	echo -e "\n${YELLOW}⚠️  Aguarde 2-3 minutos antes de executar outro teste.${NC}"
	;;

5)
	echo -e "\n${BLUE}═══════════════════════════════════════════════════════════${NC}"
	echo -e "${BLUE}  Executando: TESTE DE DISPONIBILIDADE (15 minutos)${NC}"
	echo -e "${BLUE}═══════════════════════════════════════════════════════════${NC}\n"
	echo -e "${YELLOW}⏱️  Este teste levará 30 minutos para ser concluído.${NC}\n"

	k6 run \
		-e BASE_URL="${BASE_URL}" \
		--summary-export="${REPORTS_DIR}/availability-test-${TIMESTAMP}.json" \
		--out json="${REPORTS_DIR}/availability-test-${TIMESTAMP}-raw.json" \
		tests/k6/availability-test.js

	echo -e "\n${GREEN}✓ Teste concluído!${NC}"
	echo -e "Relatório salvo em: ${REPORTS_DIR}/availability-test-${TIMESTAMP}.json"
	;;

6)
	echo -e "\n${BLUE}═══════════════════════════════════════════════════════════${NC}"
	echo -e "${BLUE}  Executando: TODOS OS TESTES (Sequencial)${NC}"
	echo -e "${BLUE}═══════════════════════════════════════════════════════════${NC}\n"
	echo -e "${YELLOW}⏱️  Duração estimada: ~40 minutos${NC}"
	echo -e "${YELLOW}⚠️  O teste de disponibilidade (30 min) NÃO será executado.${NC}\n"

	# Teste 1: Load FT OFF
	echo -e "\n${CYAN}[1/4] Teste de Carga SEM FT...${NC}"
	k6 run -e BASE_URL="${BASE_URL}" \
		--summary-export="${REPORTS_DIR}/load-test-ft-off-${TIMESTAMP}.json" \
		tests/k6/load-test-ft-off.js

	echo -e "\n${CYAN}⏸️  Aguardando 60s para recuperação do sistema...${NC}"
	sleep 60

	# Teste 2: Load FT ON
	echo -e "\n${CYAN}[2/4] Teste de Carga COM FT...${NC}"
	k6 run -e BASE_URL="${BASE_URL}" \
		--summary-export="${REPORTS_DIR}/load-test-ft-on-${TIMESTAMP}.json" \
		tests/k6/load-test-ft-on.js

	echo -e "\n${CYAN}⏸️  Aguardando 120s para recuperação do sistema...${NC}"
	sleep 120

	# Teste 3: Stress FT OFF
	echo -e "\n${CYAN}[3/4] Teste de Estresse SEM FT...${NC}"
	k6 run -e BASE_URL="${BASE_URL}" \
		--summary-export="${REPORTS_DIR}/stress-test-ft-off-${TIMESTAMP}.json" \
		tests/k6/stress-test-ft-off.js

	echo -e "\n${CYAN}⏸️  Aguardando 180s para recuperação do sistema...${NC}"
	sleep 180

	# Teste 4: Stress FT ON
	echo -e "\n${CYAN}[4/4] Teste de Estresse COM FT...${NC}"
	k6 run -e BASE_URL="${BASE_URL}" \
		--summary-export="${REPORTS_DIR}/stress-test-ft-on-${TIMESTAMP}.json" \
		tests/k6/stress-test-ft-on.js

	echo -e "\n${GREEN}════════════════════════════════════════════════════════════${NC}"
	echo -e "${GREEN}  ✓ TODOS OS TESTES CONCLUÍDOS!${NC}"
	echo -e "${GREEN}════════════════════════════════════════════════════════════${NC}"
	echo -e "\nRelatórios salvos em: ${REPORTS_DIR}/"
	echo -e "Timestamp: ${TIMESTAMP}\n"
	;;

7)
	echo -e "\n${BLUE}═══════════════════════════════════════════════════════════${NC}"
	echo -e "${BLUE}  Executando: COMPARAÇÃO FT (Load Tests)${NC}"
	echo -e "${BLUE}═══════════════════════════════════════════════════════════${NC}\n"
	echo -e "${YELLOW}⏱️  Duração estimada: ~10 minutos${NC}\n"

	# Teste 1: Load FT OFF
	echo -e "\n${CYAN}[1/2] Teste de Carga SEM FT...${NC}"
	k6 run -e BASE_URL="${BASE_URL}" \
		--summary-export="${REPORTS_DIR}/load-test-ft-off-${TIMESTAMP}.json" \
		tests/k6/load-test-ft-off.js

	echo -e "\n${CYAN}⏸️  Aguardando 90s para recuperação do sistema...${NC}"
	sleep 90

	# Teste 2: Load FT ON
	echo -e "\n${CYAN}[2/2] Teste de Carga COM FT...${NC}"
	k6 run -e BASE_URL="${BASE_URL}" \
		--summary-export="${REPORTS_DIR}/load-test-ft-on-${TIMESTAMP}.json" \
		tests/k6/load-test-ft-on.js

	echo -e "\n${GREEN}════════════════════════════════════════════════════════════${NC}"
	echo -e "${GREEN}  ✓ COMPARAÇÃO CONCLUÍDA!${NC}"
	echo -e "${GREEN}════════════════════════════════════════════════════════════${NC}"
	echo -e "\nRelatórios salvos em: ${REPORTS_DIR}/"
	echo -e "\n${CYAN}💡 Dica: Compare os arquivos JSON para análise detalhada:${NC}"
	echo -e "   - load-test-ft-off-${TIMESTAMP}.json"
	echo -e "   - load-test-ft-on-${TIMESTAMP}.json\n"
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
echo ""
