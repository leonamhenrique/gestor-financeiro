-- O pagamento de fatura passa a saber de onde veio.
--
-- Ate aqui `invoice_payments` tinha conta, valor e data, e mais nada. Isso
-- bastava enquanto todo pagamento nascia de alguem tocando em "Pagar
-- fatura". Com a importacao criando pagamentos, faltam tres coisas:
--
-- 1. O LOTE. Sem ele, "Desfazer esta importacao" nao alcanca o pagamento:
--    desfazer doze faturas deixaria doze pagamentos para tras, com o
--    dinheiro fora da conta e as faturas marcadas como pagas. Um desfazer
--    que mente e pior que nenhum.
--
-- 2. O ID DA PERNA DO CARTAO: a linha "pagamento de fatura" que vem DENTRO
--    da fatura. Sem ele, importar o mesmo extrato duas vezes cria o
--    pagamento duas vezes.
--
-- 3. O ID DA PERNA DA CONTA: o debito correspondente no extrato bancario.
--    O MESMO pagamento aparece nos dois lugares quando os dois estao
--    conectados, e sem onde escrever o segundo id nao ha como dizer "este
--    debito ja e aquele pagamento" -- ele entraria de novo, como despesa.
ALTER TABLE "invoice_payments" ADD COLUMN "import_batch_id" TEXT;
ALTER TABLE "invoice_payments" ADD COLUMN "imported_at" TIMESTAMP(3);
ALTER TABLE "invoice_payments" ADD COLUMN "provider_tx_id_cartao" TEXT;
ALTER TABLE "invoice_payments" ADD COLUMN "provider_tx_id_conta" TEXT;

-- Dois pagamentos nao podem carregar o mesmo id do provedor. E a mesma
-- trava dos lancamentos (`transactions`), e e ela que segura a corrida de
-- duas abas importando o mesmo extrato ao mesmo tempo -- o segundo aborta
-- o lote inteiro em vez de gravar metade.
--
-- Por USUARIO nao da: a tabela nao tem `user_id` (ela chega la pela
-- fatura). O id do provedor ja e unico no provedor, e o espaco e por
-- consentimento -- colisao entre duas pessoas exigiria o mesmo id emitido
-- duas vezes, que e o que o provedor garante nao fazer.
CREATE UNIQUE INDEX "invoice_payments_provider_tx_id_cartao_key"
    ON "invoice_payments" ("provider_tx_id_cartao");
CREATE UNIQUE INDEX "invoice_payments_provider_tx_id_conta_key"
    ON "invoice_payments" ("provider_tx_id_conta");

-- Desfazer uma importacao busca tudo que ela criou.
CREATE INDEX "invoice_payments_import_batch_id_idx"
    ON "invoice_payments" ("import_batch_id");
