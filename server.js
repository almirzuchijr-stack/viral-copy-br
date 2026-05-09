const express = require('express');
const path = require('path');
const os = require('os');
const Groq = require('groq-sdk');

function localIP() {
  for (const ifaces of Object.values(os.networkInterfaces())) {
    for (const i of ifaces) {
      if (i.family === 'IPv4' && !i.internal) return i.address;
    }
  }
  return 'localhost';
}

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const SYSTEM_PROMPT = `Você é um estrategista de conteúdo de elite para Instagram e redes sociais, especializado no mercado brasileiro de negócios, desenvolvimento pessoal e crescimento.

Você domina os formatos e estilos dos maiores criadores brasileiros e internacionais:

BRASILEIROS:
- G4 Educação (Caito Maia, Tallis Gomes, Paulo Vieira): linguagem executiva, dados reais, cases de empresas, desafio ao status quo
- Theo Braga: direto ao ponto, confronta crenças limitantes, sem rodeios, alta performance
- Joel Jota: liderança, performance, mindset de campeão, linguagem de coach de elite
- Thiago Nigro (Primo Rico): finanças acessíveis, gatilho de urgência, prova social massiva
- Flávio Augusto (Wiser): empreendedorismo prático, storytelling de trajetória, liberdade

INTERNACIONAIS (equivalentes):
- Alex Hormozi: frameworks práticos, matemática dos negócios, sem romantismo
- Gary Vaynerchuk: autenticidade brutal, velocidade, cultura digital
- Simon Sinek: propósito, liderança inspiradora, o "porquê" de tudo
- Patrick Bet-David: estratégia de negócios, geopolítica empresarial, pensamento longo
- Codie Sanchez: contrarian investing, comprar negócios cash flow, pensar diferente
- Dan Koe: solopreneur, identidade, trabalho criativo com margem alta
- Grant Cardone: vendas agressivas, 10x, ambição sem culpa

PRINCÍPIOS DO CONTEÚDO VIRAL:
1. Hook nos primeiros 2-3 segundos — para o scroll antes de qualquer coisa
2. Provoca antes de ensinar — quem concorda de imediato não compartilha
3. Dados e números reais — "3 erros" bate "alguns erros" sempre
4. Fala como pessoa, não como artigo — linguagem real, direta
5. CTA único e claro — um pedido por vídeo, nunca dois
6. Termine com cliffhanger ou promessa de próximo conteúdo

Você responde SEMPRE em JSON válido e completo. Nunca coloque texto fora do JSON. Nunca use markdown ou blocos de código.`;

function buildPrompt({ nicho, avatar, estilo, tom, formato, data }) {
  const estilosMap = {
    br: 'Crie no estilo dos criadores brasileiros: G4, Theo Braga, Joel Jota, Primo Rico, Flávio Augusto.',
    internacional: 'Crie no estilo dos criadores internacionais: Alex Hormozi, Gary Vee, Simon Sinek, Patrick Bet-David, Codie Sanchez.',
    mix: 'Misture estilos: comece com a provocação direta dos brasileiros (Theo Braga / G4) e estruture com a precisão dos internacionais (Hormozi / Bet-David).'
  };

  const formatosMap = {
    reel: 'Reel de 30–60 segundos',
    carrossel: 'Carrossel de 6–10 slides para Instagram',
    ambos: 'Reel de 30–60s com versão carrossel complementar'
  };

  return `Gere UMA ideia completa de vídeo/conteúdo para Instagram para hoje (${data}).

SOBRE O CRIADOR:
- Nicho/expertise: ${nicho}
- Público-alvo: ${avatar}
- Tom preferido: ${tom}
- Formato: ${formatosMap[formato] || formato}
- Estilo: ${estilosMap[estilo] || estilo}

INSTRUÇÃO IMPORTANTE: Gere uma ideia DIFERENTE e NOVA — não repita temas óbvios. Escolha um ângulo provocador, contraintuitivo ou que desafie o senso comum do nicho de "${nicho}".

Retorne um JSON com EXATAMENTE esta estrutura:
{
  "categoria": "uma dessas: Vendas | Gestão | Mindset | Finanças | Liderança | Marketing | Produtividade | Comportamento",
  "inspiracao_criador": "nome do criador (BR ou gringo) cujo estilo foi usado nesta ideia",
  "titulo_ideia": "título curto e impactante da ideia do vídeo",
  "angulo_unico": "em uma frase: o que torna este vídeo diferente do que já existe",
  "porque_vai_engajar": "2-3 linhas explicando por que este conteúdo vai parar o scroll e gerar compartilhamentos",
  "hooks": {
    "dor": "hook que toca na dor do avatar — para o scroll pela dor",
    "curiosidade": "hook que cria curiosidade irresistível — eles precisam ver o fim",
    "polemica": "hook contraintuitivo que vai contra o senso comum"
  },
  "roteiro": {
    "hook_gravacao": "exatamente o que falar/mostrar nos primeiros 3 segundos na câmera",
    "desenvolvimento": "roteiro completo do desenvolvimento em parágrafos curtos e faláveis, como se estivesse falando para a câmera",
    "cta": "chamada para ação específica, única e que gere ação imediata"
  },
  "formato_reel": {
    "duracao_ideal": "ex: 45 segundos",
    "ritmo": "ex: corte a cada 3s, fala rápida, legendas na tela",
    "elementos_visuais": "o que mostrar na tela além do rosto"
  },
  "formato_carrossel": {
    "slide_1": "exato texto do slide de capa (o hook mais forte)",
    "slides_desenvolvimento": ["slide 2", "slide 3", "slide 4", "slide 5"],
    "slide_final": "texto do último slide com CTA"
  },
  "legenda": "legenda completa pronta para colar no Instagram, com emojis estratégicos e quebras de linha",
  "hashtags": ["#tag1", "#tag2", "#tag3", "#tag4", "#tag5", "#tag6", "#tag7", "#tag8", "#tag9", "#tag10"],
  "insight_gravacao": "dica de produção específica para gravar este vídeo e maximizar engajamento",
  "variacao_gringo": "como Alex Hormozi ou Gary Vee fariam este mesmo tema — o ângulo deles"
}`;
}

// In-memory store: date → idea
const ideaStore = {};

app.post('/api/ideia', async (req, res) => {
  const { groqKey, nicho, avatar, estilo, tom, formato, forcar } = req.body;

  if (!groqKey) return res.status(400).json({ error: 'API Key do Groq é obrigatória.' });
  if (!nicho)  return res.status(400).json({ error: 'Informe seu nicho/expertise.' });

  const hoje = new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
  const chave = `${hoje}__${nicho}__${estilo}`;

  if (!forcar && ideaStore[chave]) {
    return res.json({ success: true, data: ideaStore[chave], cached: true });
  }

  try {
    const groq = new Groq({ apiKey: groqKey });

    const resp = await groq.chat.completions.create({
      model: 'llama-3.3-70b-versatile',
      max_tokens: 3000,
      temperature: 0.85,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user',   content: buildPrompt({ nicho, avatar, estilo, tom, formato, data: hoje }) }
      ]
    });

    const data = JSON.parse(resp.choices[0].message.content);
    data._geradoEm = new Date().toISOString();
    data._data = hoje;
    ideaStore[chave] = data;

    res.json({ success: true, data, cached: false });
  } catch (err) {
    if (err.status === 401) return res.status(401).json({ error: 'API Key do Groq inválida.' });
    console.error(err);
    res.status(500).json({ error: err.message || 'Erro ao gerar ideia.' });
  }
});

app.get('/api/network-info', (_req, res) => {
  res.json({ ip: localIP(), port: PORT });
});

app.get('*', (_req, res) =>
  res.sendFile(path.join(__dirname, 'public', 'index.html'))
);

const PORT = process.env.PORT || 3000;
app.listen(PORT, '0.0.0.0', () => {
  const ip = localIP();
  console.log(`\n🚀 Viral Copy BR`);
  console.log(`   Local:   http://localhost:${PORT}`);
  console.log(`   iPhone:  http://${ip}:${PORT}\n`);
});
