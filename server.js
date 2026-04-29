require('dotenv').config({ path: require('path').join(__dirname, '.env'), override: true });
const express = require('express');
const multer = require('multer');
const Anthropic = require('@anthropic-ai/sdk');
const path = require('path');

const app = express();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });
const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.post('/api/analyze', upload.single('image'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Kein Bild hochgeladen' });

  const base64 = req.file.buffer.toString('base64');
  const mediaType = req.file.mimetype;

  try {
    const message = await client.messages.create({
      model: 'claude-opus-4-7',
      max_tokens: 1024,
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'image',
              source: { type: 'base64', media_type: mediaType, data: base64 },
            },
            {
              type: 'text',
              text: `Analysiere dieses Essensbild und schätze die Nährwerte.
Antworte NUR mit validem JSON in diesem Format (keine Erklärungen):
{
  "name": "Name des Gerichts",
  "calories": <Zahl>,
  "protein": <Gramm>,
  "carbs": <Gramm>,
  "fat": <Gramm>,
  "confidence": "hoch|mittel|niedrig",
  "notes": "Kurze Anmerkung zur Schätzung"
}`,
            },
          ],
        },
      ],
    });

    const text = message.content[0].text.trim();
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return res.status(500).json({ error: 'Ungültige Antwort vom Modell' });

    const result = JSON.parse(jsonMatch[0]);
    res.json(result);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Nutrition Tracker läuft auf http://localhost:${PORT}`));
