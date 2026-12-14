
import * as anchor from "@anchor-lang/core";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";

import type { Credits } from "./credits/target/types/credits";

// 1. Подключение к Solana
const connection = new anchor.web3.Connection(
  process.env.SOLANA_RPC_URL || "https://api.devnet.solana.com",
  "confirmed"
);

// 2. Загружаем кошелёк администратора
const seller = anchor.web3.Keypair.fromSecretKey(
  Uint8Array.from(
    JSON.parse(
      readFileSync(
        `${homedir()}/.config/solana/encode-bootcamp/seller.json`,
        "utf8"
      )
    )
  )
);

// 3. Создаём Anchor Provider
const provider = new anchor.AnchorProvider(
  connection,
  new anchor.Wallet(seller),
  { commitment: "confirmed" }
);

// 4. Загружаем IDL
const idl = JSON.parse(
  readFileSync("./credits/target/idl/credits.json", "utf8")
) as Credits;

// 5. Создаём клиент смарт-контракта
const program = new anchor.Program<Credits>(
  idl,
  provider
);

// 6. Вычисляем PDA покупателя
export function getCreditsPda(
  buyer: anchor.web3.PublicKey
) {
  const [pda] = anchor.web3.PublicKey.findProgramAddressSync(
    [
      Buffer.from("credits"),
      buyer.toBuffer(),
    ],
    program.programId
  );

  return pda;
}

// 7. Читаем баланс кредитов
export async function getCredits(
  buyer: anchor.web3.PublicKey
) {
  const pda = getCreditsPda(buyer);

  const account =
    await program.account.credits.fetchNullable(pda);

  return account ? account.balance.toString() : "0";
}

// 8. Начисляем кредиты
export async function topUpCredits(
  buyer: anchor.web3.PublicKey,
  amount: number
) {
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new Error("Invalid credits amount");
  }

  const pda = getCreditsPda(buyer);

  const signature = await program.methods
    .topUp(new anchor.BN(amount))
    .accountsPartial({
      credits: pda,
      user: buyer,
      admin: seller.publicKey,
      systemProgram: anchor.web3.SystemProgram.programId,
    })
    .rpc();

  return signature;
}

export async function buildSpendInstruction(
  buyer: anchor.web3.PublicKey
) {
  const pda = getCreditsPda(buyer);

  return await program.methods
    .spend()
    .accountsPartial({
      credits: pda,
      owner: buyer,
    })
    .instruction();
}
 
 