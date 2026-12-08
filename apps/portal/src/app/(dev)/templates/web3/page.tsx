import { Web3Bento, web3Sample } from "../../../../components/web3-bento";

export default function Web3Preview() {
  return (
    <div className="dark">
      <main className="tpl-theme min-h-dvh bg-background p-6 text-foreground">
        <Web3Bento {...web3Sample} />
      </main>
    </div>
  );
}
