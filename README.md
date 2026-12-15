# Financeiro · Moutta & Dinelis Advogados Associados

Plataforma interna de controle financeiro do escritório: contas a receber e a pagar, guias com
parcelamento, cobrança por PIX, conciliação de extrato bancário, fluxo de caixa, clientes, contas
bancárias, relatórios e equipe com níveis de acesso.

Feita em React + Vite, com dados e login no Supabase, publicada na Vercel.

## Como publicar

1. **Supabase** (supabase.com): crie um projeto. Em *SQL Editor*, cole o conteúdo de
   `supabase/schema.sql` e clique em *Run*. Em *Authentication → Sign In / Providers → Email*,
   desligue *Confirm email*. Em *Authentication → URL Configuration*, coloque o endereço da Vercel
   em *Site URL* (é para onde vai o link de "esqueci minha senha").
2. **Vercel** (vercel.com): *Add New → Project*, importe este repositório e, em
   *Environment Variables*, cadastre:
   - `VITE_SUPABASE_URL`: Project URL do Supabase
   - `VITE_SUPABASE_ANON_KEY`: chave *anon public* do Supabase
   Clique em *Deploy*.
3. Abra o endereço, clique em **Primeiro acesso do escritório**, crie o login da sócia e cadastre a
   equipe em **Equipe**.

## Desenvolvimento local

```bash
cp .env.example .env   # preencha as duas variáveis
npm install
npm run dev
```

## Observações

- Os dados ficam na tabela `docs` (uma linha por registro, em JSON). Só quem tem cadastro em
  Equipe consegue ler ou alterar (regras RLS do `schema.sql`).
- O nível "Somente consulta" é aplicado na interface.
- Leitura de extrato em PDF e o assistente de IA funcionam apenas na versão dentro do Claude;
  aqui use extratos em OFX, CSV ou Excel.
