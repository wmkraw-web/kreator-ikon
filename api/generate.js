// Kreator Ikon – generowanie obrazka ikony przez Fal.ai.
//
// Dlaczego tak (1.12.2026):
// - Wcześniej: flux/schnell z 4 krokami + prompt przetłumaczony przez nieoficjalny Google Translate.
//   Schnell to najtańszy i najsłabszy model (w EduBoxie wdrożony i WYCOFANY: „pszczółki” jako ptaki,
//   ucięte postacie), a tłumacz brał tylko pierwsze zdanie i gubił sens słów wieloznacznych
//   („zamek”, „klucz”, „pióro”). Stąd „AI rysuje głupoty”.
// - Teraz: GPT Image 2.5 (ten sam model, który wygrał testy w EduBoxie – rozumie polski, trzyma opis),
//   zapasy FLUX.2 pro → FLUX.1 dev. Tłumaczenia nie ma, prompt składa SERWER ze stylu z listy –
//   klient wysyła tylko temat i nazwę stylu (endpoint nie jest już darmowym generatorem dowolnych obrazków).

const STYLES = {
  flat: 'Style: clean modern flat vector icon, bold simple shapes, smooth gradients, '
    + 'soft subtle shading, thick clear silhouette that stays readable at 32 pixels, vibrant harmonious colors.',
  '3d': 'Style: glossy 3D rendered icon, soft rounded clay-like shapes, smooth glossy plastic material '
    + 'with gentle specular highlights, soft studio lighting from the top left, subtle ambient occlusion, '
    + 'vibrant saturated colors, playful and friendly, high detail but simple readable silhouette.',
  glass: 'Style: modern glassmorphism 3D icon, object made of frosted translucent glass with a soft inner glow, '
    + 'smooth gradient colors, gentle reflections and highlights, clean and elegant, simple readable silhouette.',
  crayon: 'Style: cheerful hand-drawn children\'s illustration icon, thick colorful crayon and marker strokes, '
    + 'simple shapes, warm friendly colors, clear dark outline so it stays readable at small size.'
};

const MAX_SUBJECT = 140;

function buildPrompt(subject, style) {
  return `An app icon showing: ${subject}. `
    + 'Exactly ONE main object (the subject above, interpreted literally as a school/office object or symbol when the word is ambiguous), '
    + 'centered, front three-quarter view, filling about 75% of the frame, fully visible and not cropped. '
    + `${STYLES[style] || STYLES.flat} `
    + 'Background: plain solid pure white (#FFFFFF), nothing else – no scene, no floor, no frame, no border, '
    + 'no rounded square tile, no drop shadow on the background. '
    + 'Absolutely no text, letters, numbers, labels or watermarks.';
}

const FAL = 'https://fal.run/';

function attempts(prompt) {
  return [
    // background: 'transparent' – jeśli fal go przyjmie, dostajemy PNG z przezroczystością i gumka jest zbędna;
    // jeśli odrzuci parametr (422), ta sama próba idzie bez niego.
    { label: 'gpt-image-2.5-transparent', slug: 'openai/gpt-image-2.5/sunburst/text-to-image',
      payload: { prompt, image_size: { width: 1024, height: 1024 }, quality: 'medium', background: 'transparent', output_format: 'png' } },
    { label: 'gpt-image-2.5', slug: 'openai/gpt-image-2.5/sunburst/text-to-image',
      payload: { prompt, image_size: { width: 1024, height: 1024 }, quality: 'medium' } },
    { label: 'flux-2-pro', slug: 'fal-ai/flux-2-pro',
      payload: { prompt, image_size: 'square_hd', enable_safety_checker: true } },
    { label: 'flux-1-dev', slug: 'fal-ai/flux/dev',
      payload: { prompt, image_size: 'square_hd', num_inference_steps: 28, guidance_scale: 3.5, enable_safety_checker: true } }
  ];
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ message: 'Metoda niedozwolona' });
  }

  const body = req.body || {};
  // Zgodność wstecz: stary klient wysyłał gotowy angielski `prompt` – wtedy bierzemy go jako temat.
  const subject = String(body.subject || body.prompt || '').replace(/\s+/g, ' ').trim().slice(0, MAX_SUBJECT);
  const style = Object.prototype.hasOwnProperty.call(STYLES, body.style) ? body.style : 'flat';

  if (!subject) {
    return res.status(400).json({ message: 'Napisz, co ma być na ikonie.' });
  }

  const prompt = buildPrompt(subject, style);
  const errors = [];

  for (const a of attempts(prompt)) {
    try {
      const r = await fetch(FAL + a.slug, {
        method: 'POST',
        headers: { 'Authorization': `Key ${process.env.FAL_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(a.payload)
      });
      if (!r.ok) {
        errors.push(`${a.label}: ${r.status}`);
        continue;
      }
      const data = await r.json();
      const url = data && data.images && data.images[0] && data.images[0].url;
      if (!url) { errors.push(`${a.label}: brak obrazka`); continue; }
      console.log(`[ikona] model=${a.label} style=${style}`);
      return res.status(200).json({ imageUrl: url, model: a.label, transparent: a.label.endsWith('-transparent') });
    } catch (e) {
      errors.push(`${a.label}: ${e.message}`);
    }
  }

  console.error('[ikona] wszystkie modele zawiodły:', errors.join(' | '));
  return res.status(502).json({ message: 'Nie udało się narysować ikony. Spróbuj za chwilę.' });
}

export const config = { maxDuration: 60 };
