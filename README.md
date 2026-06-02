# 🧭 Routify - Otimizador Inteligente de Rotas para Fortaleza, CE

O **Routify** é uma plataforma SaaS completa de logística e otimização de rotas focada em resolver o problema de entrega e vistoria em Fortaleza, CE. Utilizando técnicas avançadas de pesquisa operacional e geolocalização inteligente, o sistema permite importar planilhas de escolas ou pontos de entrega, geolocalizá-los e traçar a rota mais eficiente partindo e retornando ao centro logístico da **SEPOG (Secretaria de Planejamento, Orçamento e Gestão)**.

A plataforma é composta por um painel web de controle operacional, um servidor de backend de alta performance e um aplicativo móvel para acompanhamento do motorista em campo.

---

## 🚀 Funcionalidades Principais

- 📊 **Painel de Controle Operacional (Web)**:
  - Visualização de métricas de eficiência (quilometragem total salva e tempo estimado).
  - Histórico completo de rotas geradas.
  - Gerenciamento de equipe e membros da organização.

- 📈 **Mecanismo de Otimização de Rotas (TSP - Caixeiro Viajante)**:
  - Algoritmo que resolve o problema usando a heurística **Nearest Neighbor** com refinamento via **2-opt** (troca de arestas).
  - Cálculo de distâncias reais usando a fórmula de **Haversine**.
  - **Limite Diário Inteligente**: Limita automaticamente o trajeto a no máximo 10 unidades por dia para atender regras operacionais do plano gratuito.
  - **Ponto de Partida e Retorno Fixo**: Rota circular completa iniciando e terminando nas coordenadas exatas da **SEPOG**.

- 📑 **Importação e Geolocalização Avançada**:
  - Upload direto de planilhas Excel (`.xlsx`) ou arquivos `.csv`.
  - **Detecção Inteligente de Cabeçalhos**: Mapeia automaticamente colunas mesmo com acentuações (ex: `Cód. UTM`, `UNIDADE ESCOLAR`, `ENDEREÇO`).
  - **Leitura Direta de Coordenadas**: Se a planilha contiver uma coluna `COORDENADAS` (com valores `lat, lng`), o sistema lê as coordenadas diretamente, garantindo 100% de precisão geográfica e pulando chamadas de API externas.
  - **Geocodificador Nominatim (OpenStreetMap)** com tratamento de limites de requisição (sleep de 1.2s por endereço) e inteligência para estender abreviações brasileiras (ex: `Mns` para *Monsenhor*, `Des` para *Desembargador*).

- 🗺️ **Visualização Interativa**:
  - Mapa interativo (Leaflet) com linha de trajeto desenhada.
  - Marcadores de parada enumerados com tooltips permanentes no formato `Código - Nome da Escola` (ex: `GW-0241 - EM MARIA ROSELI LIMA MESQUITA`).
  - Lista lateral ordenada com a sequência ideal de paradas (**Stops Sequence Checklist**).

- 📱 **Aplicativo do Motorista (Mobile)**:
  - Visualização simples das rotas atribuídas.
  - Link direto de navegação GPS integrada no aparelho (Google Maps / Apple Maps).
  - Checklist para marcar paradas concluídas em tempo real.

- 💬 **Integração de Compartilhamento**:
  - Geração de link com rota e lista formatada enviada diretamente para o WhatsApp do motorista.

---

## 🛠️ Stack Tecnológico

O projeto é estruturado como um monorepo:

* **Backend (`/backend`)**: NestJS (TypeScript), Prisma ORM, banco de dados SQLite (`dev.db`), integração com API de Geolocalização (Nominatim / Google Geocoding).
* **Frontend Web (`/frontend-web`)**: Vite + React, Tailwind/Vanilla CSS, Leaflet Maps, Lucide Icons.
* **Frontend Mobile (`/frontend-mobile`)**: React Native + Expo, integração nativa de Deep Link com apps de GPS.

---

## 📦 Arquitetura de Comunicação

```mermaid
graph TD
    A[React Web Control Panel] -->|REST API - JSON| B[NestJS Backend API]
    C[Expo Mobile Driver App] -->|REST API - JSON| B
    B -->|Prisma Client| D[(SQLite Database dev.db)]
    B -->|Busca CEP/Endereços| E[OpenStreetMap Nominatim]
    B -->|Rota no Google Maps| F[Navegação Externa]
```

---

## 🏃 Como Rodar o Projeto

Siga os passos abaixo executando os comandos em abas separadas do seu terminal:

### 1. Requisitos Prévios
Certifique-se de ter o [Node.js](https://nodejs.org/) instalado em sua máquina.

### 2. Configurar e Iniciar o Backend
```powershell
cd backend
npm install
npm run start
```
*O servidor de backend iniciará em `http://localhost:3000` e conectará automaticamente ao banco local SQLite.*

### 3. Configurar e Iniciar o Painel Web (Frontend)
```powershell
cd frontend-web
npm install
npm run dev
```
*Acesse `http://localhost:5173` no seu navegador.*

### 4. Configurar e Iniciar o App do Motorista (Mobile)
```powershell
cd frontend-mobile
npm install
npm run start
```
*Pressione `a` para abrir no Android Emulator, `i` para o iOS Simulator, ou escaneie o QR Code no seu dispositivo móvel usando o aplicativo **Expo Go**.*

---

## 📝 Exemplo de Planilha Suportada

Para testar a importação de dados, você pode usar uma planilha contendo a seguinte estrutura:

| Cód. UTM | UNIDADE ESCOLAR | ENDEREÇO | COORDENADAS |
| :--- | :--- | :--- | :--- |
| GW-0241 | EM MARIA ROSELI LIMA MESQUITA | R FRANCISCO CALACA, 1791 - ALVARO WEYNE | -3.71718, -38.5739 |
| GW-0310 | EM DOM ANTONIO BATISTA DE FRAGOSO | AV FRANCISCO SA, 7945 - BARRA DO CEARA | -3.70466, -38.58948 |

---

## 📄 Licença

Este projeto está licenciado sob os termos da licença UNLICENSED.
