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

const resourceServer = new x402ResourceServer(
    facilitator
).register(
    DEVNET,
    new ExactSvmScheme()
);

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
            }
        },
        resourceServer
    )
);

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

app.listen(PORT, "127.0.0.1", () => {
    console.log(
        `Server running at http://127.0.0.1:${PORT}`
    );
    console.log(`Seller: ${SELLER_ADDRESS}`);
});