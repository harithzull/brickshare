import { ethers } from "ethers";

export const IS_DEMO_MODE = import.meta.env.VITE_DEMO_MODE === "true";

export const DEMO_WALLET_ADDRESS =
  "0x71C7656EC7ab88b098defB751B7401B5f6d8976F";

const STORAGE_KEY = "brickshare_demo_state_v1";

function createInitialProperties() {
  return [
    {
      id: "1",
      name: "The Canopy Residences",
      location: "Cyberjaya",
      total: "1000",
      available: "640",
      priceEth: "0.01",
      active: true,
      mine: "25",
      illustration: 0,
      description:
        "Modern low-density residential tower in Cyberjaya's tech corridor. Interactive demo listing illustrating fractional token supply, wallet balances, and transparent on-chain transfers.",
    },
    {
      id: "2",
      name: "Harbour House",
      location: "Penang",
      total: "2000",
      available: "520",
      priceEth: "0.025",
      active: true,
      mine: "10",
      illustration: 1,
      description:
        "Waterfront mixed-use development overlooking George Town harbour. Supply, pricing, and holdings update live in your browser as you buy, transfer, or administer listings.",
    },
    {
      id: "3",
      name: "Parkside Studios",
      location: "Kuala Lumpur",
      total: "1500",
      available: "0",
      priceEth: "0.015",
      active: true,
      mine: "0",
      illustration: 2,
      description:
        "Fully subscribed studio residence near KLCC Park. Demonstrates the sold-out state while still allowing existing token holders to transfer shares peer-to-peer.",
    },
    {
      id: "4",
      name: "Seri Hartamas Lofts",
      location: "Petaling Jaya",
      total: "800",
      available: "480",
      priceEth: "0.02",
      active: true,
      mine: "15",
      illustration: 0,
      description:
        "Boutique duplex lofts with direct transit access. Available for simulated fractional purchase, peer-to-peer transfer, and contract owner administration.",
    },
  ];
}

function createInitialState() {
  return {
    owner: DEMO_WALLET_ADDRESS,
    balance: ethers.utils.parseEther("4.65").toString(),
    nextBlock: 18420910,
    properties: createInitialProperties(),
    activity: [
      {
        key: "0x8a3f9c2e14b7d601e5a4f891c3d2e1f0a9b8c7d6e5f4a3b2c1d0e9f8a7b6c5d4:0",
        hash: "0x8a3f9c2e14b7d601e5a4f891c3d2e1f0a9b8c7d6e5f4a3b2c1d0e9f8a7b6c5d4",
        block: 18420905,
        logIndex: 0,
        propertyId: "4",
        amount: "15",
        type: "Purchase",
        cost: "0.3",
        counterparty: null,
      },
      {
        key: "0x4b7e1d9a20c8f312b6e5a702d4c3f2e1b0a9d8c7e6f5b4a3d2c1f0e9b8a7d6c5:0",
        hash: "0x4b7e1d9a20c8f312b6e5a702d4c3f2e1b0a9d8c7e6f5b4a3d2c1f0e9b8a7d6c5",
        block: 18420882,
        logIndex: 0,
        propertyId: "2",
        amount: "10",
        type: "Purchase",
        cost: "0.25",
        counterparty: null,
      },
      {
        key: "0x2c9d4e7f31a6b823c5d4e913f2a1b0c9d8e7f6a5b4c3d2e1f0a9b8c7d6e5f4a3:0",
        hash: "0x2c9d4e7f31a6b823c5d4e913f2a1b0c9d8e7f6a5b4c3d2e1f0a9b8c7d6e5f4a3",
        block: 18420840,
        logIndex: 0,
        propertyId: "1",
        amount: "25",
        type: "Purchase",
        cost: "0.25",
        counterparty: null,
      },
    ],
  };
}

export function hydrateDemoProperties(rawProperties, connected) {
  return rawProperties.map((property) => ({
    ...property,
    sample: false,
    mine: connected ? String(property.mine || "0") : "0",
    priceWei: ethers.utils.parseEther(String(property.priceEth)),
    documents: property.documents || [
      {
        title: "Example property overview (Markdown)",
        url: "/samples/property-overview.md",
      },
    ],
  }));
}

export function loadDemoState() {
  try {
    if (typeof window === "undefined" || !window.localStorage) {
      return createInitialState();
    }
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.properties)) {
      return createInitialState();
    }
    return parsed;
  } catch {
    return createInitialState();
  }
}

export function saveDemoState(state) {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    }
  } catch {
    // Ignore storage quota errors in private browsing modes.
  }
}

export function makeDemoTxHash(seed) {
  const bytes = ethers.utils.toUtf8Bytes(
    `${seed}:${Date.now()}:${Math.random()}`
  );
  return ethers.utils.keccak256(bytes);
}
