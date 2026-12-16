const express = require("express");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve os arquivos estáticos da pasta public (e fallback para a raiz se necessário)
app.use(express.static(path.join(__dirname, "public")));
app.use(express.static(__dirname));

function getRaulsPayKey() {
  return (
    process.env.RAULSPAY_API_KEY ||
    process.env.RAULSPAY_KEY ||
    process.env.RAULSPAY_SECRET ||
    process.env.API_KEY ||
    ""
  ).trim();
}

function parseAmountToCents(rawAmount) {
  if (typeof rawAmount === "number" && Number.isFinite(rawAmount)) {
    return Math.round(rawAmount * 100);
  }
  if (typeof rawAmount === "string") {
    const cleaned = rawAmount.replace(/[^\d.,-]/g, "").trim();
    if (!cleaned) return 0;

    let normalized = cleaned;
    if (cleaned.includes(",") && cleaned.includes(".")) {
      normalized = cleaned.replace(/\./g, "").replace(",", ".");
    } else if (cleaned.includes(",")) {
      normalized = cleaned.replace(",", ".");
    }

    const num = Number(normalized);
    if (!Number.isFinite(num) || num <= 0) return 0;

    return Math.round(num * 100);
  }
  return 0;
}

function cleanDocument(rawDoc) {
  return String(rawDoc || "").replace(/\D/g, "");
}

async function handleCreatePix(req, res) {
  try {
    const apiKey = getRaulsPayKey();
    if (!apiKey) {
      return res.status(500).json({
        error:
          "Chave da API RaulsPay não encontrada nas variáveis de ambiente do Render (RAULSPAY_API_KEY)."
      });
    }

    const body = req.body || {};
    const amount =
      typeof body.amount === "number" &&
      Number.isInteger(body.amount) &&
      body.amount >= 100 &&
      !String(body.valor || "").includes(",") &&
      !String(body.valor || "").includes(".")
        ? body.amount
        : parseAmountToCents(body.amount ?? body.valor ?? body.value);

    const customerName = String(
      body.name || body.nome || body.customer_name || "Doador"
    ).trim();
    const customerEmail = String(
      body.email || body.customer_email || ""
    ).trim();
    const cpfCnpj = cleanDocument(
      body.cpf || body.cnpj || body.cpf_cnpj || body.document || body.documento
    );
    const description = String(
      body.description || body.descricao || "Doação - Amor que Acolhe"
    ).trim();
    const externalReference = String(
      body.external_reference || body.reference || `doacao_${Date.now()}`
    ).trim();

    if (!amount || amount < 100) {
      return res.status(400).json({
        error: "Valor inválido. Informe um valor a partir de R$ 1,00."
      });
    }

    if (cpfCnpj.length !== 11 && cpfCnpj.length !== 14) {
      return res.status(400).json({
        error: "CPF deve ter 11 dígitos ou CNPJ deve ter 14 dígitos (somente números)."
      });
    }

    const payload = {
      amount,
      description,
      external_reference: externalReference,
      customer: {
        name: customerName,
        email: customerEmail,
        document: cpfCnpj
      },
      name: customerName,
      email: customerEmail,
      cpf: cpfCnpj,
      document: cpfCnpj
    };

    const response = await fetch("https://raulspay.site/api/v1/charges", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    });

    const rawText = await response.text();
    let data;
    try {
      data = JSON.parse(rawText);
    } catch {
      data = { raw: rawText };
    }

    if (!response.ok) {
      console.error("Erro RaulsPay:", response.status, data);
      return res.status(response.status).json({
        error: data?.message || data?.error || "Falha ao gerar cobrança Pix na RaulsPay.",
        details: data
      });
    }

    return res.status(200).json(data);
  } catch (err) {
    console.error("Erro interno no servidor:", err);
    return res.status(500).json({
      error: "Erro interno ao comunicar com o gateway de pagamento."
    });
  }
}

// Rotas aceitas para gerar Pix
app.post("/api/pix", handleCreatePix);
app.post("/pix", handleCreatePix);
app.post("/gerar-pix", handleCreatePix);
app.post("/charges", handleCreatePix);

// Webhook opcional para receber avisos de pagamento
app.post("/webhook", (req, res) => {
  console.log("Webhook recebido:", req.body);
  res.status(200).json({ received: true });
});

// Rota principal garantindo entrega do index.html
app.get("/{*splat}", (req, res) => {
  const publicIndex = path.join(__dirname, "public", "index.html");
  const rootIndex = path.join(__dirname, "index.html");
  res.sendFile(publicIndex, (err) => {
    if (err) {
      res.sendFile(rootIndex, (err2) => {
        if (err2) {
          res.status(404).send("Página inicial não encontrada.");
        }
      });
    }
  });
});

app.listen(PORT, () => {
  console.log(`Servidor rodando na porta ${PORT}`);
});
