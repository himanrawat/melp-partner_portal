import { StateDevPreview } from "../../../../component/state/state-dev-preview";

/** Development only (the templates layout answers 404 in production): every StatePanel state. */
export default function StatesPreview() {
  return <StateDevPreview />;
}
