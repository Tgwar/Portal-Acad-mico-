const FALLBACK_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-4-hydrogen',
];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function isRetryableGeminiError(status, message) {
  if ([404, 429, 500, 502, 503, 504].includes(status)) return true;
  const msg = String(message || '').toLowerCase();
  return (
    msg.includes('high demand') ||
    msg.includes('overloaded') ||
    msg.includes('unavailable') ||
    msg.includes('quota') ||
    msg.includes('rate limit') ||
    msg.includes('resource exhausted') ||
    msg.includes('not found') ||
    msg.includes('not supported')
  );
}

async function generateWithFallbackModels({ geminiApiKey, primaryModel, prompt, temperature = 0.8 }) {
  const cleanPrimary = String(primaryModel || '')
    .replace(/^models\//i, '')
    .trim();

  const uniqueModels = [
    ...(cleanPrimary ? [cleanPrimary] : []),
    ...FALLBACK_MODELS,
  ].filter((model, index, arr) => model && arr.indexOf(model) === index);

  // Tenta os modelos disponíveis e repete o principal uma vez após breve pausa
  const candidateModels = cleanPrimary
    ? [...uniqueModels, cleanPrimary]
    : uniqueModels;

  let lastStatus = 502;
  let lastErrorMsg = 'Nenhum modelo do Gemini respondeu no momento.';

  for (let i = 0; i < candidateModels.length; i++) {
    const modelName = candidateModels[i];
    if (i > 0) {
      await sleep(1200);
    }

    try {
      const geminiResp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          modelName
        )}:generateContent?key=${encodeURIComponent(geminiApiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: {
              temperature,
              responseMimeType: 'application/json',
            },
          }),
        }
      );

      const geminiData = await geminiResp.json();

      if (!geminiResp.ok) {
        const apiMsg = geminiData?.error?.message || 'Erro desconhecido na API do Gemini.';
        lastStatus = geminiResp.status;
        lastErrorMsg = apiMsg;

        if (isRetryableGeminiError(geminiResp.status, apiMsg)) {
          console.warn(`[Gemini Fallback Swap] Modelo "${modelName}" falhou (${geminiResp.status}): ${apiMsg}. Tentando próximo...`);
          continue;
        }

        return { ok: false, status: geminiResp.status, error: apiMsg };
      }

      const parts = geminiData?.candidates?.[0]?.content?.parts || [];
      const rawText = parts
        .filter((p) => typeof p.text === 'string' && !p.thought)
        .map((p) => p.text)
        .join('\n')
        .trim();

      if (!rawText) {
        lastStatus = 502;
        lastErrorMsg = `O modelo ${modelName} retornou uma resposta vazia.`;
        continue;
      }

      return { ok: true, rawText, usedModel: modelName };
    } catch (networkErr) {
      lastStatus = 502;
      lastErrorMsg = networkErr?.message || 'Falha de conexão com a API do Gemini.';
      console.warn(`[Gemini Fallback Swap] Erro de rede em "${modelName}":`, lastErrorMsg);
    }
  }

  return { ok: false, status: lastStatus, error: lastErrorMsg };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Método não permitido. Use POST.' });
  }

  try {
    const authHeader = req.headers.authorization || '';
    const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!idToken) {
      return res.status(401).json({ error: 'Token de autenticação não enviado.' });
    }

    const firebaseApiKey = (
      process.env.FIREBASE_API_KEY ||
      process.env.VITE_FIREBASE_API_KEY ||
      ''
    ).trim();

    const teacherEmailEnv = (
      process.env.TEACHER_EMAIL ||
      process.env.VITE_TEACHER_EMAIL ||
      ''
    )
      .trim()
      .toLowerCase();

    const geminiApiKey = (process.env.GEMINI_API_KEY || '').trim();
    const geminiModel = (process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite').trim();

    if (!firebaseApiKey || !teacherEmailEnv || !geminiApiKey) {
      return res.status(500).json({
        error: 'Variáveis de ambiente ausentes na Vercel.',
      });
    }

    const verifyResp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(
        firebaseApiKey
      )}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );

    const verifyData = await verifyResp.json();
    const userInfo = verifyData?.users?.[0];
    const verifiedEmail = (userInfo?.email || '').trim().toLowerCase();
    const allowedTeachers = teacherEmailEnv
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean);

    if (
      !verifyResp.ok ||
      !userInfo?.emailVerified ||
      !verifiedEmail ||
      !allowedTeachers.includes(verifiedEmail)
    ) {
      return res.status(403).json({ error: 'Acesso negado.' });
    }

    const {
      subject = 'Matemática',
      grade = '1ª Série EM',
      topic = '',
      standard = 'ENEM',
      questionNumber = 1,
      oldQuestionText = '',
      isAdapted = false,
      includeSvg = 'auto',
    } = req.body || {};

    const isIdeb = String(standard).toUpperCase() === 'IDEB';
    const optionsCount = isIdeb ? 4 : 5;
    const adaptedFlag = Boolean(isAdapted);

    const svgRule =
      includeSvg === 'never'
        ? 'Deixe visualSvg como "".'
        : includeSvg === 'always'
        ? 'Inclua um SVG inline limpo em visualSvg.'
        : 'Preencha visualSvg apenas se um gráfico/figura ajudar concretamente; senão deixe "".';

    const prompt = `
Crie UMA ÚNICA questão substituta em português do Brasil para substituir esta questão descartada: "${oldQuestionText}".
Contexto:
- Disciplina: ${subject}
- Série/Turma: ${grade}
- Tema: ${topic || subject}
- Padrão: ${isIdeb ? 'IDEB (4 opções)' : 'ENEM (5 opções)'}
- Modo Adaptado (AEE/PEI): ${adaptedFlag ? 'SIM (frases curtas e diretas, visualSupport com emojis-âncora e hint passo a passo)' : 'NÃO (visualSupport e hint devem ser "")'}
- SVG: ${svgRule}

Regras:
1. Sem LaTeX (use Unicode: ², ³, √, ×, ÷, π, R$).
2. Exatamente ${optionsCount} strings em "options", SEM "A)", "B)", etc.
3. "correctAnswer" deve ser exatamente igual a uma das strings de "options".
4. Retorne APENAS JSON válido neste formato:
{
  "id": ${Number(questionNumber) || 1},
  "baseText": "Texto-base...",
  "visualSvg": "",
  "visualSupport": "${adaptedFlag ? '📊 Dados | 🎯 Objetivo' : ''}",
  "question": "Pergunta...",
  "hint": "${adaptedFlag ? 'Dica passo a passo...' : ''}",
  "options": [${Array.from({ length: optionsCount }, (_, i) => `"Opção ${i + 1}"`).join(', ')}],
  "correctAnswer": "Opção 1"
}
`.trim();

    const aiResult = await generateWithFallbackModels({
      geminiApiKey,
      primaryModel: geminiModel,
      prompt,
      temperature: 0.8,
    });

    if (!aiResult.ok) {
      return res.status(aiResult.status || 502).json({
        error: `Erro no Gemini: ${aiResult.error}`,
      });
    }

    const cleanedJson = aiResult.rawText
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();

    const q = JSON.parse(cleanedJson);
    if (!q || !q.question || !Array.isArray(q.options) || !q.correctAnswer) {
      return res.status(502).json({ error: 'A questão substituta veio incompleta.' });
    }

    return res.status(200).json({
      question: {
        id: Number(questionNumber) || 1,
        baseText: String(q.baseText || ''),
        visualSvg: String(q.visualSvg || ''),
        visualSupport: String(q.visualSupport || ''),
        question: String(q.question),
        hint: String(q.hint || ''),
        options: q.options.map((o) => String(o)),
        correctAnswer: String(q.correctAnswer),
      },
      modelUsed: aiResult.usedModel,
    });
  } catch (err) {
    console.error('Erro em /api/trocar-questao:', err);
    return res.status(500).json({ error: 'Erro interno ao trocar a questão.' });
  }
}
