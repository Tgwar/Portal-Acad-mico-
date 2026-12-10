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
    const geminiModel = (process.env.GEMINI_MODEL || 'gemini-4-hydrogen').trim();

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

    const geminiResp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        geminiModel
      )}:generateContent?key=${encodeURIComponent(geminiApiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.8,
            responseMimeType: 'application/json',
          },
        }),
      }
    );

    const geminiData = await geminiResp.json();
    if (!geminiResp.ok) {
      return res.status(geminiResp.status).json({
        error: `Erro no Gemini: ${geminiData?.error?.message || 'Falha ao gerar nova questão.'}`,
      });
    }

    const parts = geminiData?.candidates?.[0]?.content?.parts || [];
    const rawText = parts
      .filter((p) => typeof p.text === 'string' && !p.thought)
      .map((p) => p.text)
      .join('\n')
      .trim()
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();

    const q = JSON.parse(rawText);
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
    });
  } catch (err) {
    console.error('Erro em /api/trocar-questao:', err);
    return res.status(500).json({ error: 'Erro interno ao trocar a questão.' });
  }
}
