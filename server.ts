import express from "express";


import {
    paymentMiddleware,
    x402ResourceServer
} from "@x402/express";

import {
    HTTPFacilitatorClient
} from "@x402/core/server";

import {
    ExactSvmScheme
} from "@x402/svm/exact/server";

import { web3 } from "@anchor-lang/core";
import {
    getCreditsPda,
    getCredits,
    topUpCredits,
} from "./credits-api";


const app = express();

const PORT = 4021;
const ADDR = "127.0.0.1";

const DEVNET =
    "solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1";

const SELLER_ADDRESS = process.env.SOLANA_PAY_TO;

if (!SELLER_ADDRESS) {
    throw new Error("SOLANA_PAY_TO is missing");
}

const facilitator = new HTTPFacilitatorClient({
    url: "https://x402.org/facilitator"
});

const processedPayments = new Set<string>();

const resourceServer = new x402ResourceServer(
    facilitator
).register(
    DEVNET,
    new ExactSvmScheme()
);

resourceServer.onAfterSettle(async (context) => {
    const { result, requirements } = context;

    if (!result.success) return;

    if (
        requirements.amount !== "100000" ||
        requirements.scheme !== "exact" ||
        requirements.network !==
        "solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1" ||
        requirements.asset !==
        "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU" ||
        requirements.payTo !== process.env.SOLANA_PAY_TO
    ) {
        return;
    }

    if (!result.payer || !result.transaction) {
        throw new Error("Missing payment details");
    }

    if (processedPayments.has(result.transaction)) {
        return;
    }

    const buyer = new web3.PublicKey(result.payer);

    processedPayments.add(result.transaction);

    try {
        const signature = await topUpCredits(buyer, 10);

        console.log("Buyer:", buyer.toBase58());
        console.log("Payment TX:", result.transaction);
        console.log("Top-up TX:", signature);
        console.log("Credits added: 10");
    } catch (error) {
        console.error(
            "Payment settled, but top-up requires review:",
            result.transaction,
            error
        );
        throw error;
    }
});

app.use(
    paymentMiddleware(
        {
            "GET /price": {
                accepts: [
                    {
                        scheme: "exact",
                        price: "$0.001",
                        network: DEVNET,
                        payTo: SELLER_ADDRESS
                    }
                ],
                description: "SOL price data",
                mimeType: "application/json"
            },
            "POST /topup": {
                accepts: {
                    scheme: "exact",
                    price: "$0.10",
                    network: DEVNET,
                    payTo: SELLER_ADDRESS,
                },
                description: "Purchase 10 API credits",
                mimeType: "application/json",
            },
        },
        resourceServer
    )
);

app.post("/topup", (req, res) => {
    res.status(200).json({
        message: "Check your credits balance after payment",
        creditsPurchased: 10,
    });
});

app.get(
    "/price",
    (req, res) => {
        res.json({
            symbol: "SOL",
            price: 150.25,
            currency: "USD",
            source: "DEMO",
        });
    }
);


app.get("/credits/:wallet", async (req, res) => {
    try {
        const buyer = new web3.PublicKey(req.params.wallet);

        const pda = getCreditsPda(buyer);
        const balance = await getCredits(buyer);

        res.json({
            wallet: buyer.toBase58(),
            pda: pda.toBase58(),
            credits: balance,
        });
    } catch (error) {
        console.error(error);

        res.status(500).json({
            error: "Failed to read credits",
        });
    }
});

app.listen(PORT, "127.0.0.1", () => {
    console.log(
        `Server running at http://127.0.0.1:${PORT}`
    );
    console.log(`Seller: ${SELLER_ADDRESS}`);
});
