// The production icon, as GitHub shows the T3 Code app, whatever this build's channel.
const appIconUrl = new URL("../../public/apple-touch-icon.png",import.meta.url).href;

export function T3AppIcon(props: { readonly className?: string }) {
  return <img src={appIconUrl} alt="" className={props.className} />;
}

