import { Module } from '@nestjs/common';
import { TransactionsController } from './transactions.controller';
import { TransactionsService } from './transactions.service';
import { TransfersModule } from '../transfers/transfers.module';
import { CreditCardsModule } from '../credit-cards/credit-cards.module';

@Module({
  // A importação pode trazer transferência junto com lançamento, no mesmo
  // lote e na mesma transação de banco. Quem sabe mexer em saldo de duas
  // contas é o módulo de transferência, e continua sendo só ele.
  // `CreditCardsModule` entra pelo PAGAMENTO DE FATURA: importar doze meses
  // de cartão cria os pagamentos no mesmo lote, e quem sabe pagar fatura
  // (travar o cartão, conferir o pagável, mexer no saldo, reconsolidar) é o
  // serviço de lá. Repetir essas quatro regras aqui seria tê-las em dois
  // lugares. Mão única: o módulo de cartão não conhece este.
  imports: [TransfersModule, CreditCardsModule],
  controllers: [TransactionsController],
  providers: [TransactionsService],
  // Exportado para o módulo de despesas compartilhadas poder criar o
  // lançamento e a divisão dele na MESMA transação de banco.
  exports: [TransactionsService],
})
export class TransactionsModule {}
