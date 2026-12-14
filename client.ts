import { createKeyPairFromBytes, createKeyPairSignerFromBytes } from "@solana/kit";
import { wrapFetchWithPayment, x402Client } from "@x402/fetch";
import { DEVNET_RPC_URL, ExactSvmScheme } from "@x402/svm";

import { readFileSync } from "node:fs";
import { homedir } from "node:os";

const DEVNET = "solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1";
const USDC_MINT = "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU";
const SELLER = "2NP3pUFr2sgWuG5uUiCG6f7PMq96eAXaoHwKUL7LTtQ3";

const mode = process.argv[2] ?? "price";

if (mode !== "price" && mode !== "topup") {
    throw new Error("Usage: price or topup");
}

const MAX_PAYMENT =
    mode === "topup" ? 100_000n : 1_000n;


const keypairPath = `${homedir()}/.config/solana/encode-bootcamp/buyer.json`;

console.log(keypairPath);

const keypairBytes = new Uint8Array(
    JSON.parse(readFileSync(keypairPath, "utf-8"))
);

const signer = await createKeyPairSignerFromBytes(
    keypairBytes
);

console.log("buyer: ", signer.address);

const client = new x402Client();

client.registerPolicy((_, requirements) =>
    requirements.filter(({
        network, asset, amount, payTo
    }) =>
        network == DEVNET &&
        asset == USDC_MINT &&
        payTo == SELLER &&
        BigInt(amount) > 0n &&
        BigInt(amount) <= MAX_PAYMENT
    )
);

client.register(
    DEVNET,
    new ExactSvmScheme(signer)
);

const payFetch = wrapFetchWithPayment(fetch, client);

const response = await payFetch(
    `http://localhost:4021/${mode}`,
    {
        method: mode === "topup" ? "POST" : "GET",
    }
);

console.log("http status: ", response.status);

if (!response.ok) {
    console.log(await response.text());
    throw new Error("Payment or request failed");
}

console.log("purchased data: ");
console.log(await response.json());

// 10. Decode settlement receipt
const receipt = response.headers.get("PAYMENT-RESPONSE");

if (receipt) {
    const settlement = JSON.parse(
        Buffer.from(receipt, "base64").toString("utf8")
    );

    console.log("Settlement:", settlement);

    if (settlement.transaction) {
        console.log(
            `https://explorer.solana.com/tx/${settlement.transaction}?cluster=devnet`
        );
    }
}