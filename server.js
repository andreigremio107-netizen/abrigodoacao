import "dotenv/config";
import express from "express";
import cors from "cors";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

const app = express();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3000;
const API_BASE = "https://raulspay.site/api/v1";
const API_KEY = process.env.RAULSPAY_API_KEY;

if (!API_KEY) {
  console.error("Configure RAULSPAY_API_KEY no ambiente antes de iniciar.");
  process.exit(1);
}

// Permite que o site HTMLy chame este backend hospedado no Render.
app.use(cors({ origin: ["https://doeagora.htmly.com.br"], methods: ["GET", "POST"], allowedHeaders: ["Content-Type"] }));

// Preserve raw webhook body to validate HMAC-SHA256.
app.post("/webhook/raulspay", express.raw({ type: "application/json" }), (req, res) => {
  const signatureHeader = req.get("X-RaulsPay-Signature") || "";
  const supplied = signatureHeader.replace(/^sha256=/i, "").trim().toLowerCase();
  const expected = crypto.createHmac("sha256", API_KEY).update(req.body).digest("hex");
  const a = Buffer.from(supplied, "hex");
  const b = Buffer.from(expected, "hex");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(401).send("Assinatura inválida");
  }
  let event;
  try { event = JSON.parse(req.body.toString("utf8")); }
  catch { return res.status(400).send("JSON inválido"); }

  // Neste site não há produto a liberar. O front-end consulta o status diretamente
  // na API do gateway; o webhook fica validado para futuras notificações/registro.
  if (event.event === "charge.paid" && event.status === "paid") {
    console.log("Doação paga:", event.id, event.amount, event.external_reference || "");
  }
  return res.sendStatus(200);
});

app.use(express.json({ limit: "20kb" }));
app.use(express.static(path.join(__dirname, "public")));

app.post("/api/create-charge", async (req, res) => {
  try {
    const { amount, name, email, document } = req.body || {};
    const numericAmount = Number(amount);
    const cleanDocument = String(document || "").replace(/\D/g, "");
    if (!Number.isFinite(numericAmount) || numericAmount < 1 || numericAmount > 100000 ||
        !String(name || "").trim() || !/^\S+@\S+\.\S+$/.test(String(email || "")) ||
        ![11,14].includes(cleanDocument.length)) {
      return res.status(400).json({ error: "Informe valor válido, nome, e-mail e CPF/CNPJ." });
    }

    const externalReference = `doacao-${crypto.randomUUID()}`;
    const gatewayResponse = await fetch(`${API_BASE}/charges`, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        amount: Math.round(numericAmount * 100),
        description: "Doação para reconstrução do abrigo de animais",
        external_reference: externalReference,
        customer: {
          name: String(name).trim(),
          email: String(email).trim(),
          document: cleanDocument
        }
      })
    });

    const data = await gatewayResponse.json().catch(() => ({}));
    if (!gatewayResponse.ok) {
      console.error("RaulsPay create charge error:", gatewayResponse.status, data);
      return res.status(502).json({ error: data.message || data.error || "O gateway recusou a criação da cobrança." });
    }
    if (!data.id) {
      console.error("Resposta inesperada da RaulsPay:", data);
      return res.status(502).json({ error: "O gateway não retornou o ID da cobrança." });
    }
    return res.json({
      id: data.id,
      pix_code: data.pix_code || "",
      qr_image: data.qr_image || "",
      status: data.status || "pending"
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: "Erro interno ao gerar o PIX." });
  }
});

app.get("/api/charge-status/:id", async (req, res) => {
  try {
    const id = String(req.params.id || "");
    if (!/^[A-Za-z0-9_-]{1,160}$/.test(id)) return res.status(400).json({ error: "ID inválido." });
    const gatewayResponse = await fetch(`${API_BASE}/charges/${encodeURIComponent(id)}`, {
      headers: { "Authorization": `Bearer ${API_KEY}` }
    });
    const data = await gatewayResponse.json().catch(() => ({}));
    if (!gatewayResponse.ok) {
      console.error("RaulsPay status error:", gatewayResponse.status, data);
      return res.status(502).json({ error: "Não foi possível consultar o pagamento." });
    }
    return res.json({ id: data.id, status: data.status });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: "Erro interno ao consultar o pagamento." });
  }
});

app.listen(PORT, () => console.log(`Site do abrigo disponível na porta ${PORT}`));
