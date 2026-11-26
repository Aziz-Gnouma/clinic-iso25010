import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import { AsyncLocalStorage } from 'node:async_hooks';

export type Db = Prisma.TransactionClient;

/**
 * Single Prisma client. Repositories always go through `db`, which transparently
 * returns the current transaction client when called inside `inTransaction`.
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly transactionContext = new AsyncLocalStorage<Db>();

  /**
   * A method, not a getter: PrismaClient is wrapped in a Proxy whose `get` trap invokes
   * getters on the raw target (without model delegates); a method call keeps `this` = proxy.
   */
  db(): Db {
    return this.transactionContext.getStore() ?? this;
  }

  inTransaction<T>(work: () => Promise<T>): Promise<T> {
    if (this.transactionContext.getStore()) return work();
    return this.$transaction((tx) => this.transactionContext.run(tx, work), { maxWait: 5_000, timeout: 15_000 });
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
