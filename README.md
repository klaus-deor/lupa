<p align="right"><b>Português</b> · <a href="README.en.md">English</a></p>

<p align="center">
  <img src="assets/icon.png" width="104" alt="Ícone do Lupa">
</p>

<h1 align="center">Lupa</h1>

<p align="center">
  <b>O gerenciador de armazenamento do celular, só que para o seu PC com Windows.</b><br>
  Veja o que está instalado, onde está e o que mais pesa. Depois libere espaço sem medo de apagar o que não devia.
</p>

<p align="center">
  <img alt="Windows 10 e 11" src="https://img.shields.io/badge/Windows-10%20%7C%2011-0078D4?logo=windows&logoColor=white">
  <img alt="Electron 44" src="https://img.shields.io/badge/Electron-44-47848F?logo=electron&logoColor=white">
  <img alt="Node.js 22.12 ou superior" src="https://img.shields.io/badge/Node.js-%E2%89%A5%2022.12-5FA04E?logo=nodedotjs&logoColor=white">
  <img alt="100% local" src="https://img.shields.io/badge/dados-100%25%20locais-22c55e">
  <img alt="Licença MIT" src="https://img.shields.io/badge/licen%C3%A7a-MIT-blue">
  <a href="https://github.com/klaus-deor/lupa/releases/latest"><img alt="Última versão" src="https://img.shields.io/github/v/release/klaus-deor/lupa?label=vers%C3%A3o&color=7c6bff"></a>
</p>

<p align="center">
  <a href="https://github.com/klaus-deor/lupa/releases/latest"><b>⬇️ Baixar para Windows</b></a> · portátil, sem instalação · <a href="README.en.md">Read in English</a>
</p>

<p align="center">
  <img src="docs/images/overview.png" alt="Visão geral do Lupa: discos, categorias que mais ocupam, maiores arquivos e pastas" width="920">
</p>

<p align="center"><sub>As capturas usam um computador de demonstração fictício (veja <a href="#capturas-de-tela">como elas são geradas</a>). Nenhum dado real aparece aqui.</sub></p>

---

## Sumário

- [Por que o Lupa existe](#por-que-o-lupa-existe)
- [Tour pelas telas](#tour-pelas-telas)
- [Apagar com segurança](#apagar-com-segurança)
- [Privacidade](#privacidade)
- [Como usar](#como-usar)
- [Como funciona por dentro](#como-funciona-por-dentro)
- [Desenvolvimento](#desenvolvimento)
- [Capturas de tela](#capturas-de-tela)
- [Limitações conhecidas](#limitações-conhecidas)
- [Licença](#licença)

## Por que o Lupa existe

No celular, uma tela responde "o que está ocupando meu armazenamento?". No Windows, a mesma resposta fica espalhada: a lista de aplicativos instalados mostra tamanhos incompletos, cada loja de jogos tem a sua biblioteca e o Explorador não soma pastas. Modelos de IA, caches, instaladores esquecidos e cópias duplicadas vão se acumulando sem ninguém ver.

O Lupa junta tudo numa janela só:

- **o que está instalado**: programas, apps da Microsoft Store e jogos de nove plataformas, com o tamanho real medido na pasta;
- **o que está guardado**: cada arquivo dos discos escolhidos, classificado em 14 categorias e somado por pasta, tipo e extensão;
- **o que dá para tirar**: sugestões de limpeza, duplicados confirmados pelo conteúdo e atalhos para desinstalar pelo caminho oficial.

## Tour pelas telas

### Visão geral

Cada disco aparece com uma barra colorida por categoria. Logo abaixo vêm o ranking do que mais ocupa, os maiores arquivos, as pastas mais pesadas, os maiores programas e jogos e um bloco de **sugestões de limpeza**.

<p align="center">
  <img src="docs/images/cleanup.png" alt="Sugestões de limpeza: temporários e cache, Lixeira, instaladores, Downloads, arquivos grandes e esquecidos e duplicados" width="920">
</p>

As sugestões nunca apagam nada sozinhas. Elas abrem a lista já filtrada:

| Sugestão | O que mostra |
| --- | --- |
| Temporários e cache | `Temp`, caches de navegador, GPU, pip e npm, despejos de falha |
| Lixeira | o que já foi apagado e ainda ocupa espaço |
| Instaladores | `.msi`, `.exe` baixados, `.apk`, `.msix` |
| Pasta Downloads | tudo o que você baixou, do maior para o menor |
| Grandes e esquecidos | arquivos pessoais acima de 500 MB sem alteração há mais de um ano |
| Duplicados | busca sob demanda por cópias idênticas |

### Programas

Tudo o que o Windows registra como instalado: registro (64 e 32 bits, por máquina e por usuário) e Microsoft Store. O tamanho é **medido na pasta de instalação**, em segundo plano, porque o valor informado pelos instaladores costuma estar errado ou ausente. Componentes do sistema (runtimes, redistribuíveis, atualizações) ficam escondidos até você pedir.

<p align="center">
  <img src="docs/images/apps.png" alt="Lista de programas com editor, local, data de instalação, tamanho medido e botão de desinstalar" width="920">
</p>

### Jogos

Steam, Epic Games, Xbox / Game Pass, EA, GOG, Ubisoft, Riot, Battle.net e Rockstar, com capa (quando a plataforma guarda uma), tamanho e local. Se o Lupa classificar algo errado, o menu `⋯` marca qualquer programa como jogo, e vice-versa. A escolha fica salva.

<p align="center">
  <img src="docs/images/games.png" alt="Grade de jogos com capas, plataforma, tamanho e botão de desinstalar" width="920">
</p>

### Arquivos

A lista de todos os arquivos escaneados, com filtros que se combinam: categoria, **só arquivos pessoais** (sem jogos, programas, código e cache), tamanho mínimo, data de alteração, extensão e busca por nome ou pasta. A lista carrega aos poucos conforme você rola, então funciona igual com milhões de arquivos.

<p align="center">
  <img src="docs/images/files.png" alt="Lista de arquivos pessoais acima de 1 GB ordenados por tamanho" width="920">
</p>

### Pastas

Navegue pela árvore do disco do maior para o menor, com a proporção de cada pasta e a composição por categoria. Daqui você abre a pasta no Explorador, lista os arquivos dela, vê os tipos ou procura duplicados só ali dentro.

<p align="center">
  <img src="docs/images/folders.png" alt="Navegação por pastas mostrando o conteúdo da pasta do usuário por tamanho" width="920">
</p>

### Tipos de arquivo

Quanto cada categoria ocupa e, dentro dela, quais extensões pesam mais. Um clique na extensão leva para a lista de arquivos dela.

<p align="center">
  <img src="docs/images/types.png" alt="Categorias com barras de proporção e extensões dentro de Modelos de IA" width="920">
</p>

<details>
<summary><b>As 14 categorias e como cada arquivo é classificado</b></summary>

<br>

A classificação usa duas pistas. A primeira é **a pasta onde o arquivo está**: tudo dentro de `steamapps` é jogo, tudo dentro de `node_modules` é desenvolvimento, tudo na Lixeira é Lixeira. A segunda é a **extensão**, usada quando a pasta não define nada. As pastas dos programas e jogos encontrados no inventário também entram como pista.

| Categoria | Exemplos |
| --- | --- |
| Vídeos | `mp4`, `mkv`, `mov`, `webm`, `m2ts` |
| Imagens | `jpg`, `png`, `heic`, `webp`, RAW (`cr3`, `nef`, `dng`…) |
| Áudio | `mp3`, `flac`, `wav`, `m4a`, `opus` |
| Documentos | `pdf`, `docx`, `xlsx`, `pptx`, `epub`, `csv` |
| Design e 3D | `psd`, `ai`, `blend`, `fbx`, `aep`, `prproj` |
| Compactados e ISOs | `zip`, `7z`, `rar`, `iso`, `vhdx` |
| Instaladores | `msi`, `msix`, `apk` e `.exe` dentro de Downloads |
| Jogos | pastas das plataformas e dos jogos detectados |
| Programas e sistema | `Program Files`, `AppData\Local\Programs`, `Windows`, `exe`/`dll` |
| Modelos de IA | `safetensors`, `gguf`, `onnx`, `ckpt`, `pt` e as pastas do Ollama, LM Studio, Hugging Face e ComfyUI |
| Desenvolvimento | `node_modules`, `.git`, `.venv`, `site-packages`, código-fonte |
| Temporários e cache | `Temp`, `Cache`, `DXCache`, `CrashDumps`, caches do pip e do npm, `.tmp`, `.crdownload` |
| Lixeira | `$Recycle.Bin` |
| Outros | o que não se encaixa em nada acima |

</details>

### Duplicados

O Lupa encontra cópias **idênticas byte a byte**. Arquivos com o mesmo nome ou parecidos não contam. Por padrão ele olha só arquivos pessoais (vídeos, fotos, documentos, compactados, modelos…), porque arquivos repetidos entre programas e jogos são normais e necessários. Um botão marca todas as cópias extras e mantém a mais antiga de cada grupo.

<p align="center">
  <img src="docs/images/duplicates.png" alt="Grupos de arquivos duplicados com as cópias extras selecionadas" width="920">
</p>

```mermaid
flowchart LR
    A[Arquivos acima do<br/>tamanho mínimo] --> B{Mesmo<br/>tamanho?}
    B -- não --> X[descarta]
    B -- sim --> C{Mesmo arquivo<br/>via hard link?}
    C -- sim --> X
    C -- não --> D{Amostras iguais?<br/>início, meio e fim}
    D -- não --> X
    D -- sim --> E{Hash do<br/>conteúdo inteiro igual?}
    E -- não --> X
    E -- sim --> F[Duplicado confirmado]
```

## Apagar com segurança

O Lupa ajuda a decidir, e quem decide é você. Todas as ações destrutivas passam por uma confirmação que mostra o que vai acontecer.

<table>
  <tr>
    <td width="50%"><img src="docs/images/trash.png" alt="Confirmação antes de mover 13 itens para a Lixeira"></td>
    <td width="50%"><img src="docs/images/uninstall.png" alt="Confirmação antes de desinstalar um jogo pela plataforma"></td>
  </tr>
  <tr>
    <td align="center"><sub>Mover para a Lixeira: lista o que será movido e o espaço total</sub></td>
    <td align="center"><sub>Desinstalar: sempre pelo caminho oficial</sub></td>
  </tr>
</table>

- **Nada é apagado de vez.** Os arquivos vão para a Lixeira do Windows e podem ser restaurados. Se o Windows não conseguir pôr algo na Lixeira (por ser grande demais, por exemplo), a operação é cancelada e nada some.
- **Pastas essenciais ficam bloqueadas:** a raiz dos discos, `C:\Windows`, as áreas de recuperação e inicialização e as pastas-base (`Usuários`, `Documentos`, `Downloads`, `Program Files`…). Você pode apagar o conteúdo delas, mas nunca a pasta em si.
- **Áreas sensíveis pedem uma confirmação extra:** pastas de programas e jogos instalados, `ProgramData` e `AppData`. O aviso explica o motivo e sugere o caminho certo, que costuma ser desinstalar.
- **Programas saem pelo desinstalador oficial.** Instaladores MSI usam `MsiExec /X`, apps da Store usam `Remove-AppxPackage`, jogos do Steam usam `steam://uninstall` e os demais jogos abrem a plataforma deles. O Lupa nunca apaga a pasta de um programa por conta própria e atualiza a lista quando o desinstalador termina.
- **Nas confirmações destrutivas, o foco começa em "Cancelar"**, para que um Enter apressado não apague nada.

## Privacidade

- **Tudo roda no seu computador.** O Lupa não tem servidor, conta, telemetria nem atualização automática. A interface roda com uma política de segurança (`connect-src 'none'`) que bloqueia qualquer conexão de rede.
- **O escaneamento lê só metadados:** nome, tamanho, data e atributos. O conteúdo dos arquivos só é lido na busca por duplicados, e apenas dos candidatos, para calcular o hash.
- **O índice fica só na memória** e some quando você fecha o app. O disco guarda apenas suas preferências (`%APPDATA%\Lupa\settings.json`): discos escolhidos, correções de programa/jogo e se os componentes do sistema aparecem.

<p align="center">
  <img src="docs/images/scan.png" alt="Janela para escolher discos e pastas antes de escanear" width="760">
</p>

## Como usar

1. Baixe o `Lupa-<versão>.exe` na página de [Releases](https://github.com/klaus-deor/lupa/releases/latest). Ele é portátil: não precisa instalar, é só abrir. Se preferir, rode a partir do código-fonte (veja [Desenvolvimento](#desenvolvimento)).
2. Abra o **Lupa**. As abas **Programas** e **Jogos** carregam na hora.
3. Para ver os arquivos, clique em **Escanear agora** (todos os discos fixos) ou escolha discos e pastas específicos.
4. Explore pela **Visão geral** ou pelas abas da barra lateral. Selecione itens e use **Mover para a Lixeira** ou a tecla <kbd>Delete</kbd>.

| Atalho | Ação |
| --- | --- |
| <kbd>Delete</kbd> | move os itens selecionados para a Lixeira (com confirmação) |
| <kbd>Esc</kbd> | fecha menus e janelas e limpa a seleção |
| <kbd>Backspace</kbd> | volta uma pasta na aba Pastas |

> [!NOTE]
> O executável não tem assinatura digital, então o Windows SmartScreen pode avisar na primeira execução. Clique em **Mais informações → Executar assim mesmo**, ou rode a partir do código-fonte.

## Como funciona por dentro

```mermaid
flowchart LR
    subgraph Interface["Interface (renderer)"]
        UI["HTML, CSS e módulos JS<br/>sem framework"]
    end
    subgraph Main["Processo principal (Electron)"]
        IPC["IPC + regras de segurança<br/>Lixeira e desinstalação"]
    end
    subgraph Workers["worker_threads"]
        IDX["Índice de arquivos<br/>varredura, consultas, duplicados"]
        MEA["Medição das pastas<br/>de programas e jogos"]
    end
    UI -- "preload (contextIsolation)" --> IPC
    IPC --> IDX
    IPC --> MEA
    IPC -- PowerShell --> INV["Inventário<br/>Registro, Store, Steam, Epic, GOG…"]
    IDX -- "koffi → FindFirstFileExW" --> DISK[("Discos")]
    MEA -- "koffi → FindFirstFileExW" --> DISK
```

**Varredura rápida.** O Lupa lista as pastas chamando `FindFirstFileExW` direto da `kernel32.dll` (via [koffi](https://koffi.dev)), com `FIND_FIRST_EX_LARGE_FETCH`. Cada chamada já devolve nome, tamanho, data e atributos, sem precisar de um `stat` por arquivo. Se o módulo nativo não carregar, ele volta para `fs.readdirSync` + `lstat`. Junções e links simbólicos não são seguidos (para não contar nada duas vezes) e arquivos que existem só na nuvem, como os do OneDrive sob demanda, aparecem na lista mas não entram na soma do espaço ocupado.

**Índice em colunas.** Os arquivos ficam em *typed arrays* (tamanho, data, categoria, extensão, pasta) em vez de milhões de objetos. As pastas são numeradas em pré-ordem, então "tudo dentro da pasta X" é um intervalo contínuo de índices. Somar, filtrar ou listar uma subárvore não exige percorrer a árvore.

**Inventário.** Um script PowerShell lê as chaves `Uninstall` do registro (64 bits, `WOW6432Node` e usuário) e os pacotes Appx com o nome amigável do manifesto. Os manifestos das lojas completam a lista: `libraryfolders.vdf` e `appmanifest_*.acf` do Steam, `*.item` da Epic e o registro do GOG e da Ubisoft. Depois, heurísticas de editor e de pasta reconhecem EA, Riot, Battle.net e afins e descartam launchers auxiliares.

**Números.** Num PC de testes com cerca de 2,1 milhões de arquivos (680 GB), o escaneamento completo do `C:\` levou ~56 s na primeira vez e ~20 s nas seguintes, com ~175 MB de memória no índice. Filtros sobre o disco inteiro respondem em milissegundos.

## Desenvolvimento

**Requisitos:** Windows 10 ou 11 (x64) e Node.js 22.12 ou superior.

```powershell
git clone https://github.com/klaus-deor/lupa.git
cd lupa
npm install
npm start
```

| Comando | O que faz |
| --- | --- |
| `npm start` | abre o app em modo de desenvolvimento |
| `npm test` | testes do núcleo com `node:test` (índice, categorias, duplicados, inventário, regras de segurança) |
| `npm run smoke` | teste de ponta a ponta dentro do Electron: cria uma pasta de teste, escaneia, filtra, acha duplicados, abre todas as telas e move um arquivo de 1 KB (`lupa-teste-lixeira.txt`) para a Lixeira de verdade |
| `npm run build` | gera `dist/Lupa-<versão>.exe`, portátil e sem instalação |
| `npm run pack` | gera a versão descompactada em `dist/win-unpacked` |
| `npm run icon` | redesenha `assets/icon.png` e `assets/icon.ico` sem dependências externas |
| `npm run capture -- "C:\"` | escaneia uma pasta e fotografa cada tela em `artifacts/captures` |
| `npm run demo:screens` | refaz as imagens deste README com o computador de demonstração |

<details>
<summary><b>Estrutura do projeto</b></summary>

```
src/
  main.js              processo principal: janela, IPC, desinstalação, Lixeira
  preload.js           ponte segura (contextIsolation) entre interface e processo principal
  demo.js              modo demonstração (inventário e discos fictícios)
  smoke.js             teste de ponta a ponta e captura de telas
  core/
    fastdir.js         listagem rápida de pastas (FindFirstFileExW via koffi; reserva em fs)
    file-index.js      índice em colunas com consultas, filtros e remoção
    categories.js      categorias por extensão e por tipo de pasta
    duplicates.js      duplicados: tamanho → amostras → hash completo
    inventory.js       programas e jogos (registro, Store, Steam, Epic, GOG, Ubisoft…)
    safety.js          regras de proteção antes de mover para a Lixeira
    scan-worker.js     worker que guarda o índice e responde às consultas
    worker-client.js   cliente dos workers (chamadas, cancelamento)
    powershell.js      execução de scripts PowerShell codificados
    vdf.js             leitor do formato VDF do Steam
    settings.js        preferências do usuário
  renderer/
    index.html         janela principal (com CSP restritiva)
    styles.css         tema escuro e componentes
    js/                interface em módulos ES, sem framework
      views/           Visão geral, Programas, Jogos, Arquivos, Pastas, Tipos, Duplicados
scripts/
  make-icon.js         desenha o ícone (rasterizador + codificador PNG/ICO próprios)
  capture.js           captura de telas com dados reais
  demo/                computador de demonstração usado no README
tests/                 testes com node:test
```

</details>

## Capturas de tela

As imagens deste README saem de `npm run demo:screens`, que monta um **computador fictício** e fotografa o app de verdade rodando sobre ele:

1. `scripts/demo/build.js` cria cerca de 8.600 arquivos de uma usuária inventada, a "Ana": vídeos, fotos, modelos de IA, projetos, jogos, backups e duplicados de propósito. Os arquivos grandes são **esparsos** no NTFS, então somam ~1,1 TB lógicos e ocupam só algumas centenas de MB no disco.
2. As capas dos oito jogos (todos inventados) são desenhadas por código em `scripts/demo/covers.js`.
3. O script associa as pastas às letras `D:` e `E:` com `subst`, abre o Lupa com `LUPA_DEMO` (inventário e discos fictícios, sem desinstalar ou apagar nada), escaneia, segue o roteiro de `scripts/demo/steps.json` e desfaz o `subst` no fim.

## Limitações conhecidas

- Só funciona no Windows: a varredura, o inventário e a desinstalação dependem de APIs do sistema.
- Pastas sem permissão de leitura são puladas e contadas como negadas. Rodar como administrador mostra mais coisas dentro de `C:\Windows` e `ProgramData`.
- Programas que não informam a pasta de instalação mostram o tamanho declarado pelo instalador, marcado com `≈`.
- Jogos de plataformas sem manifesto local podem aparecer como programas. Use `⋯ → Marcar como jogo`.
- O executável não é assinado digitalmente.

## Licença

Distribuído sob a licença [MIT](LICENSE).
