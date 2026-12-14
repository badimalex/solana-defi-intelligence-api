import * as anchor from "@anchor-lang/core";
import { Program } from "@anchor-lang/core";
import { Credits } from "../target/types/credits";
import { strict as assert } from "assert";

// describe("credits", () => {
//   // Configure the client to use the local cluster.
//   anchor.setProvider(anchor.AnchorProvider.env());

//   const program = anchor.workspace.credits as Program<Credits>;

//   it("Is initialized!", async () => {
//     // Add your test here.
//     const tx = await program.methods.initialize().rpc();
//     console.log("Your transaction signature", tx);
//   });
// });


describe("credits", () => {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);

  const program = anchor.workspace.Credits as Program<Credits>;

  const admin = provider.wallet;
  const alice = anchor.web3.Keypair.generate();
  const mallory = anchor.web3.Keypair.generate();

  const [alicePda] = anchor.web3.PublicKey.findProgramAddressSync(
    [
      Buffer.from("credits"),
      alice.publicKey.toBuffer(),
    ],
    program.programId
  );

  before(async () => {
    for (const user of [alice, mallory]) {
      const sig = await provider.connection.requestAirdrop(
        user.publicKey,
        anchor.web3.LAMPORTS_PER_SOL
      );

      await provider.connection.confirmTransaction(sig, "confirmed");
    }
  });

  it("Admin tops up 10, Alice spends 3", async () => {
    await program.methods
      .topUp(new anchor.BN(10))
      .accountsPartial({
        credits: alicePda,
        user: alice.publicKey,
        admin: admin.publicKey,
        systemProgram: anchor.web3.SystemProgram.programId,
      })
      .rpc();

    for (let i = 0; i < 3; i++) {
      await program.methods
        .spend()
        .accountsPartial({
          credits: alicePda,
          owner: alice.publicKey,
        })
        .signers([alice])
        .rpc();
    }

    const account = await program.account.credits.fetch(alicePda);

    assert.equal(account.balance.toNumber(), 7);
  });

  it("Mallory cannot spend Alice's credits", async () => {
    await assert.rejects(
      async () => {
        await program.methods
          .spend()
          .accountsPartial({
            credits: alicePda,
            owner: mallory.publicKey,
          })
          .signers([mallory])
          .rpc();
      },
      /ConstraintSeeds|ConstraintHasOne/
    );
  });

  it("Mallory cannot top up credits", async () => {
    await assert.rejects(
      async () => {
        await program.methods
          .topUp(new anchor.BN(100))
          .accountsPartial({
            credits: alicePda,
            user: alice.publicKey,
            admin: mallory.publicKey,
            systemProgram: anchor.web3.SystemProgram.programId,
          })
          .signers([mallory])
          .rpc();
      },
      /ConstraintAddress/
    );
  });

  it("Balance cannot overflow", async () => {
    await assert.rejects(
      async () => {
        await program.methods
          .topUp(new anchor.BN("18446744073709551615"))
          .accountsPartial({
            credits: alicePda,
            user: alice.publicKey,
            admin: admin.publicKey,
            systemProgram: anchor.web3.SystemProgram.programId,
          })
          .rpc();
      },
      /Overflow/
    );
  });

  it("Cannot spend when balance is zero", async () => {
    for (let i = 0; i < 7; i++) {
      await program.methods
        .spend()
        .accountsPartial({
          credits: alicePda,
          owner: alice.publicKey,
        })
        .signers([alice])
        .rpc();
    }

    const account = await program.account.credits.fetch(alicePda);

    assert.equal(account.balance.toNumber(), 0);

    await assert.rejects(
      async () => {
        await program.methods
          .spend()
          .accountsPartial({
            credits: alicePda,
            owner: alice.publicKey,
          })
          .signers([alice])
          .rpc();
      },
      /NoCredits/
    );
  });
});
