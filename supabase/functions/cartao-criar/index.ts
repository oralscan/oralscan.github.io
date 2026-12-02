// Cria o link de pagamento por CARTÃO (Checkout Pro do Mercado Pago) para uma compra
// pendente do dentista logado. O cartão é digitado na página do Mercado Pago: os dados
// nunca passam pelo app. A confirmação chega pelo mesmo webhook do PIX (pix-webhook),
// que consulta o pagamento na API e libera os créditos.
// Segredo necessário (Supabase > Edge Functions > Secrets): MP_ACCESS_TOKEN
import { createClient } from 'npm:@supabase/supabase-js@2.45.4'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

// para onde o Mercado Pago pode devolver o dentista depois de pagar
const ORIGENS = ['https://oralscan.app.br/', 'https://www.oralscan.app.br/', 'https://oralscan.github.io/', 'http://localhost:5180/']
const PARCELAS_MAX = 12 // juros do parcelamento ficam com quem parcela (padrão do Mercado Pago)

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const url = Deno.env.get('SUPABASE_URL')!
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const jwt = (req.headers.get('Authorization') ?? '').replace('Bearer ', '')
    const { data: { user } } = await admin.auth.getUser(jwt)
    if (!user) return json({ erro: 'Faça login.' }, 401)

    const { compra_id, origem } = await req.json()
    const { data: compra } = await admin.from('compras').select('*').eq('id', compra_id).single()
    if (!compra || compra.dentista_id !== user.id) return json({ erro: 'Compra não encontrada.' }, 404)
    if (compra.status !== 'pendente') return json({ erro: 'Compra já está ' + compra.status }, 400)

    const token = Deno.env.get('MP_ACCESS_TOKEN')
    if (!token) return json({ erro: 'O pagamento por cartão ainda não foi ativado pela clínica.' }, 501)

    const base = ORIGENS.includes(origem) ? origem : ORIGENS[0]
    const volta = `${base}#/compra/${compra.id}`
    const { data: perfil } = await admin.from('perfis').select('nome,email').eq('id', user.id).single()

    const resp = await fetch('https://api.mercadopago.com/checkout/preferences', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: [{
          id: compra.combo_id || compra.id,
          title: `Oral Scan – ${compra.combo_nome}`,
          description: compra.tipo === "adicional" ? "Produtos impressos do escaneamento" : `${compra.qtd_creditos} crédito(s) Oral Scan`,
          quantity: 1,
          currency_id: 'BRL',
          unit_price: Number(compra.valor),
        }],
        external_reference: compra.id,
        notification_url: `${url}/functions/v1/pix-webhook`,
        back_urls: { success: volta, pending: volta, failure: volta },
        auto_return: 'approved',
        statement_descriptor: 'ORALSCAN',
        payer: { email: perfil?.email || user.email, name: perfil?.nome },
        // só cartão (crédito/débito); PIX tem a própria tela no app
        payment_methods: {
          excluded_payment_types: [{ id: 'ticket' }, { id: 'bank_transfer' }, { id: 'atm' }],
          installments: PARCELAS_MAX,
          default_installments: 1,
        },
        expires: true,
        expiration_date_to: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      }),
    })
    const pref = await resp.json()
    if (!resp.ok) return json({ erro: 'Falha no Mercado Pago', detalhe: pref }, 502)
    return json({ ok: true, link: pref.init_point })
  } catch (e) {
    return json({ erro: String(e) }, 500)
  }
})

function json(b: unknown, status = 200) {
  return new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
}
