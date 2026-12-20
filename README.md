# glTF Delivery Studio

Inspect glTF 2.0 and GLB assets for web delivery. Review geometry estimates, materials, texture dimensions where supported, embedded resources and configurable budgets. Compare versions, plan optimization and export evidence as JSON, CSV and verified LoaF visual capsules.

## Try it

Visit https://gltf-delivery-studio.pages.dev/ to inspect one GLB locally in your browser. The local preview accepts files up to 2 MiB. The MCP endpoint is https://gltf-delivery-studio.pages.dev/mcp .

Example JSON for POST /v1/preview or /v1/pack

```json
{"assets":[{"name":"sample","gltf":{"asset":{"version":"2.0"},"meshes":[]}}],"budgets":{"bytes":2097152,"triangles":100000,"textureEdge":2048,"materials":32}}
```

Supply `glbBase64` instead of `gltf` to inspect a binary GLB. Free preview supports one asset. Paid batches support six assets within the 6 MiB request limit. JSON asset byte counts describe the submitted JSON, and external files are never fetched. Geometry counts are estimates from accessors. PNG and JPEG dimensions are detected where available. Other formats may have unknown dimensions. This tool performs selected checks and does not replace Khronos validation or target-device rendering tests.

## Payments

POST /v1/pack requests 30 USDC on Base through x402. GET /payments lists manual payment options. Manual fulfillment requires a delivery arrangement. Stripe checkout requires the STUDIO_STRIPE_SECRET_KEY secret. Checkout returns 503 until configured. Cloudflare and payment providers may charge usage or transaction fees.

## Development

Run `npm ci`, `npm test` and `npm run build:pages`. Deploy with `npx wrangler pages deploy pages --project-name gltf-delivery-studio --branch main`. MIT licensed. See THIRD_PARTY_NOTICES.md for attribution.
