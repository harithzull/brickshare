import { useCallback, useMemo, useRef, useState } from "react";
import { ethers } from "ethers";
import {
  DEMO_WALLET_ADDRESS,
  hydrateDemoProperties,
  loadDemoState,
  makeDemoTxHash,
  saveDemoState,
} from "../lib/demo-mode";
import {
  formatEth,
  positiveInteger,
  prettyError,
  purchaseCost,
  shortAddress,
} from "../lib/marketplace";

const DEMO_FEE = ethers.utils.parseEther("0.00042");

export default function useDemoBrickShare() {
  const [store, setStore] = useState(() => loadDemoState());
  const [connected, setConnected] = useState(true);
  const [notice, setNotice] = useState(null);
  const [tx, setTx] = useState(null);
  const [quote, setQuote] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [readAt, setReadAt] = useState(() => new Date().toISOString());
  const lock = useRef(false);

  const wallet = useMemo(
    () => (connected ? { account: DEMO_WALLET_ADDRESS } : null),
    [connected]
  );

  const properties = useMemo(
    () => hydrateDemoProperties(store.properties, connected),
    [store.properties, connected]
  );

  const isOwner =
    !!wallet && store.owner.toLowerCase() === wallet.account.toLowerCase();

  const busy = tx?.status === "awaiting" || tx?.status === "pending";

  const commit = useCallback((updater) => {
    setStore((prev) => {
      const next = updater(prev);
      saveDemoState(next);
      return next;
    });
    setReadAt(new Date().toISOString());
  }, []);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await new Promise((resolve) => setTimeout(resolve, 180));
    setReadAt(new Date().toISOString());
    setRefreshing(false);
  }, []);

  const connect = async () => {
    setConnected(true);
    setNotice(null);
  };

  const disconnect = () => {
    setConnected(false);
    setQuote(null);
    setNotice(null);
  };

  const review = (title, description, value, execute, onDone) => {
    if (lock.current) return;
    if (!wallet) {
      setConnected(true);
    }
    setNotice(null);
    setQuote({
      title,
      description,
      value: ethers.BigNumber.from(value || 0),
      fee: DEMO_FEE,
      from: DEMO_WALLET_ADDRESS,
      execute,
      onDone,
    });
  };

  const confirm = async () => {
    if (lock.current || !quote) return;
    lock.current = true;
    const current = quote;
    setQuote(null);
    const hash = makeDemoTxHash(current.title);
    setTx({
      status: "pending",
      title: current.title,
      message: "Recording simulated transaction…",
      hash,
    });
    try {
      await new Promise((resolve) => setTimeout(resolve, 350));
      commit((prev) => current.execute(prev, hash));
      setTx({
        status: "success",
        title: `${current.title} confirmed`,
        message: "Demo state updated in your browser.",
        hash,
      });
      current.onDone?.();
    } catch (error) {
      setTx({
        status: "error",
        title: `${current.title} failed`,
        message: prettyError(error),
      });
    } finally {
      lock.current = false;
    }
  };

  const buy = (property, amountInput) => {
    try {
      const value = purchaseCost(property, amountInput);
      const qty = positiveInteger(amountInput);
      review(
        "Buy property tokens",
        `${qty.toString()} tokens of ${property.name}.`,
        value,
        (prev, hash) => {
          const nextBlock = prev.nextBlock + 1;
          const nextProperties = prev.properties.map((item) => {
            if (item.id !== property.id) return item;
            const avail = ethers.BigNumber.from(item.available);
            if (!item.active) throw new Error("This listing is inactive.");
            if (qty.gt(avail))
              throw new Error("There are not enough tokens available.");
            const mine = ethers.BigNumber.from(item.mine || "0");
            return {
              ...item,
              available: avail.sub(qty).toString(),
              mine: mine.add(qty).toString(),
            };
          });
          const nextBalance = ethers.BigNumber.from(prev.balance)
            .add(value)
            .toString();
          return {
            ...prev,
            nextBlock,
            balance: nextBalance,
            properties: nextProperties,
            activity: [
              {
                key: `${hash}:0`,
                hash,
                block: nextBlock,
                logIndex: 0,
                propertyId: property.id,
                amount: qty.toString(),
                type: "Purchase",
                cost: formatEth(value),
                counterparty: null,
              },
              ...prev.activity,
            ],
          };
        }
      );
    } catch (error) {
      setNotice(prettyError(error));
    }
  };

  const transfer = (form, onDone) => {
    try {
      const property = properties.find((p) => p.id === form.id);
      const qty = positiveInteger(form.amount);
      if (!property || qty.gt(property.mine))
        throw new Error("You do not own enough tokens for this transfer.");
      if (!ethers.utils.isAddress(form.to.trim()))
        throw new Error("Enter a valid recipient wallet address.");
      const recipient = ethers.utils.getAddress(form.to.trim());
      if (recipient === ethers.constants.AddressZero)
        throw new Error("Recipient cannot be the zero address.");
      review(
        "Transfer property tokens",
        `Send ${qty.toString()} tokens to ${shortAddress(recipient)}.`,
        0,
        (prev, hash) => {
          const nextBlock = prev.nextBlock + 1;
          const nextProperties = prev.properties.map((item) => {
            if (item.id !== form.id) return item;
            const mine = ethers.BigNumber.from(item.mine || "0");
            if (qty.gt(mine))
              throw new Error(
                "You do not own enough tokens for this transfer."
              );
            return {
              ...item,
              mine: mine.sub(qty).toString(),
            };
          });
          return {
            ...prev,
            nextBlock,
            properties: nextProperties,
            activity: [
              {
                key: `${hash}:0`,
                hash,
                block: nextBlock,
                logIndex: 0,
                propertyId: form.id,
                amount: qty.toString(),
                type: "Sent",
                cost: null,
                counterparty: recipient,
              },
              ...prev.activity,
            ],
          };
        },
        onDone
      );
    } catch (error) {
      setNotice(prettyError(error));
    }
  };

  const add = (form, onDone) => {
    try {
      if (!isOwner)
        throw new Error("Only the administrator can add properties.");
      if (!form.name.trim() || !form.location.trim())
        throw new Error("Enter a name and location.");
      const total = positiveInteger(form.total, "Total supply");
      if (!/^(?:0|[1-9]\d*)(?:\.\d{1,18})?$/.test(form.price.trim()))
        throw new Error("Enter an ETH price with up to 18 decimal places.");
      const price = ethers.utils.parseEther(form.price.trim());
      if (price.lte(0))
        throw new Error("Token price must be greater than zero.");
      const name = form.name.trim();
      const location = form.location.trim();
      const priceEth = formatEth(price);
      review(
        "Add property",
        `Create ${name} in ${location}.`,
        0,
        (prev) => {
          const nextId = String(prev.properties.length + 1);
          return {
            ...prev,
            nextBlock: prev.nextBlock + 1,
            properties: [
              ...prev.properties,
              {
                id: nextId,
                name,
                location,
                total: total.toString(),
                available: total.toString(),
                priceEth,
                active: true,
                mine: "0",
                illustration: prev.properties.length % 3,
                description:
                  "Newly listed fractional property created in interactive demo mode.",
              },
            ],
          };
        },
        onDone
      );
    } catch (error) {
      setNotice(prettyError(error));
    }
  };

  const withdraw = () => {
    if (!isOwner) {
      setNotice("Only the administrator can withdraw funds.");
      return;
    }
    review(
      "Withdraw collected funds",
      `Send the entire contract balance to ${shortAddress(wallet?.account)}.`,
      0,
      (prev) => ({
        ...prev,
        nextBlock: prev.nextBlock + 1,
        balance: "0",
      })
    );
  };

  const setPropertyStatus = (property) => {
    if (!isOwner) {
      setNotice("Only the administrator can change property status.");
      return;
    }
    review(
      property.active ? "Deactivate property" : "Activate property",
      property.active
        ? `Stop new purchases for ${property.name}. Existing holders can still transfer tokens.`
        : `Allow new purchases for ${property.name} when tokens are available.`,
      0,
      (prev) => ({
        ...prev,
        nextBlock: prev.nextBlock + 1,
        properties: prev.properties.map((item) =>
          item.id === property.id ? { ...item, active: !item.active } : item
        ),
      })
    );
  };

  const market = {
    dataAccount: wallet?.account || null,
    status: "ready",
    readAt,
    properties,
    owner: store.owner,
    balance: store.balance,
    activity: connected ? store.activity : [],
    activityError: null,
    metadata: { status: "disabled", configured: false },
    refreshing,
    refresh,
    provider: null,
  };

  return {
    wallet,
    connecting: false,
    walletChain: null,
    notice,
    tx,
    quote,
    estimating: false,
    market,
    isOwner,
    busy,
    connect,
    switchNetwork: async () => {},
    confirm,
    buy,
    transfer,
    add,
    withdraw,
    setPropertyStatus,
    disconnect,
    cancelReview: () => setQuote(null),
    dismissNotice: () => setNotice(null),
    dismissTx: () => setTx(null),
  };
}
