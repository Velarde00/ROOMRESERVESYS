import Icon from "@/components/Icon.jsx";

export default function PageHeading({ level = 1, icon, className = "", children }) {
  const content = <><Icon name={icon} className="page-heading-icon" />{children}</>;
  const classes = `page-heading ${className}`.trim();
  return level === 2 ? <h2 className={classes}>{content}</h2> : <h1 className={classes}>{content}</h1>;
}
