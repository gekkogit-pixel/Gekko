# Overdrive Online

O site exibe os menus, carrega os circuitos e envia comandos por WebSocket. Um processo Node dedicado administra os lobbies, simula a corrida a 60 Hz e envia estados a até 20 Hz. O navegador prevê a movimentação entre atualizações. O servidor decide colisões, recuperação, voltas, tempos e classificação. A autorização do proprietário pertence ao lobby e não à execução da corrida.

## Testar localmente

Na raiz do Jogaço, instale as dependências e execute os dois serviços em terminais separados.

```sh
npm ci --prefix overdrive
npm --prefix overdrive start
npm run dev -- -H 127.0.0.1 -p 8785
```

Abra [Overdrive local](http://127.0.0.1:8785/volta-rapida?play=1). Para simular jogadores independentes, use dois perfis de navegador ou uma janela anônima e compartilhe o convite. Em desenvolvimento, o site usa a porta 8787 para a conexão à corrida. Confirme a disponibilidade em `http://127.0.0.1:8787/healthz`. O comando `npm --prefix overdrive test` executa os testes de configuração, propriedade, recuperação de sessão e corrida.

## Disponibilizar no Jogasso

1. Escolha uma instância Node.js 22.13+ ou Docker contínua, em uma região próxima dos jogadores, com TLS e encaminhamento WebSocket para `/v1`.
2. Defina `OVERDRIVE_HOST=0.0.0.0`, `PORT` conforme o provedor e `OVERDRIVE_SITE_ORIGINS` com as origens HTTPS exatas do Jogasso e dos ambientes de testes que devem acessar o serviço, separadas por vírgulas.
3. Na configuração do Next.js, defina `OVERDRIVE_RACE_ORIGIN` com a origem HTTPS pública dessa instância. Essa configuração é lida no servidor e enviada ao cliente como endereço da conexão.
4. Publique o serviço e o site a partir da mesma revisão. Confira `/healthz` e a criação de uma sala a partir do domínio do Jogasso.

Para usar Docker, na raiz execute `docker build -f overdrive/Dockerfile -t overdrive-race .`. O serviço tem uma dependência de execução, `ws`. O Supabase continua disponível para os recursos do site que já o utilizam.

## Estado e continuidade

Uma instância mantém o diretório e as corridas em memória. Reiniciar o serviço encerra os lobbies e as corridas em andamento. Uma desconexão temporária reserva a vaga por 12 segundos e interrompe o comando do veículo. Quando a reserva vence, o jogador sai e o servidor registra seu abandono se a prova estiver em andamento. Se ele era o dono, o lobby passa para outro participante. Lobbies vazios são removidos imediatamente após a última saída ou expiração. Lobbies inativos expiram após 30 minutos.

Para distribuir carga entre instâncias no futuro, mantenha cada corrida em um único processo autoritativo e roteie as conexões para a instância dona da sala. O diretório compartilhado e a persistência de campeonatos são extensões do serviço. Os campeonatos mantêm o elenco e os resultados no mesmo processo que valida as corridas.

## Filas

O serviço gerencia duas filas por ordem de chegada, com quatro vagas reais por partida. Corrida Única sorteia uma pista. No Grand Prix da Fila, o servidor sorteia quatro pistas e só repete depois de usar todo o catálogo. No lobby, o anfitrião pode sortear ou definir a ordem das quatro etapas. O servidor aplica a tabela de Grand Prix em `public/volta-rapida/championship-points.js` e desempata pela sequência de colocações, seguida do tempo total para quem concluiu todas as corridas. Entre as etapas há 12 segundos para consultar a classificação, seguidos do carregamento da pista seguinte. Abandonos rendem zero ponto na etapa. A classificação final do Grand Prix de lobby oferece retorno à sala original.

A revanche tem prazo de 30 segundos e exige os quatro votos. A fila fica separada das sessões de lobby. A primeira etapa espera o carregamento dos quatro jogadores por até 45 segundos. Os testes exercitam a formação, a exclusividade da sessão, as quatro etapas, as recusas, as desconexões e o fim do prazo de votação.

## Geometria dos circuitos

O serviço executa os mesmos módulos de pista, física e cronometragem do navegador. Os contatos de cenário calculados a partir das artes são exportados para `server/contacts.json`. Quando alterar a posição ou o recorte de cenário que afeta colisão, atualize esse arquivo na mesma revisão com `node scripts/export-overdrive-contacts.cjs`, usando Playwright com o Jogasso local em execução. É possível indicar o módulo `playwright-core` com `PLAYWRIGHT_MODULE` e a instalação do Chrome com `CHROME_PATH`.

## Estatísticas online

O servidor mantém um banco SQLite por instância em `overdrive/data/statistics.sqlite`. Para produção, monte um volume persistente em `/app/overdrive/data` ou configure `OVERDRIVE_STATS_DB` com o caminho de um arquivo em armazenamento durável. Faça backups com o mecanismo de backup do SQLite ou com o serviço parado, preservando os arquivos WAL. Use uma instância de escrita por banco. Encaminhe também `POST /v1/profile-ticket` ao serviço. O menu do site precisa executar o route handler `/api/overdrive/profile` e alcançar a mesma origem definida em `OVERDRIVE_RACE_ORIGIN`.

O projeto do Jogasso não fornece login compartilhado. O site emite uma credencial de convidado aleatória em cookie HttpOnly, renovada por um ano a cada conexão. Em produção ela é restrita a HTTPS e ao host do site. O serviço vincula as participações a um identificador derivado da credencial e emite bilhetes de conexão de uso único. Trocar o apelido mantém o histórico. Limpar o cookie ou usar outro perfil do navegador cria outra identidade. Uma futura integração de contas precisará de um identificador imutável do provedor, prova de sessão verificável no servidor e um fluxo autenticado de associação ao convidado.

O registro começa no grid oficial, apenas para quem participou daquela etapa. Tempos válidos de volta vêm dos checkpoints da simulação. O cronômetro de atividade vai da luz verde até a chegada ou o abandono. O servidor salva chegadas e abandonos assim que confirmados e mantém checkpoints de tempo a cada 15 segundos durante a corrida. Uma interrupção do serviço preserva os resultados já gravados e a parcela confirmada do tempo; a prova interrompida não gera abandono automático para um piloto ainda ativo.

Os percentuais usam o número de largadas da seleção. A posição média de corrida considera chegadas classificadas. Um Grand Prix concluído exige completar as quatro etapas. Vitórias, pódios e posição média de campeonato usam a classificação oficial final dos pilotos com pelo menos uma chegada. Uma etapa abandonada pode conservar uma volta válida feita antes do abandono. Os identificadores de prova e campeonato, origem, circuito, veículo e participantes ficam separados para consultas e expansões futuras.
