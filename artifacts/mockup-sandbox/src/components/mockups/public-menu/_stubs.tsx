import React from "react";
export function useLocation(): [string, (path: string) => void] { return ["/ouvidoria", () => {}]; }
export function Link({ children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement>) { return <a {...props} onClick={event => event.preventDefault()}>{children}</a>; }
export function useQuery(options: any): { data: any } { return { data: undefined }; }
export function Helmet({ children }: any) { return null; }
export function ServiceRatingWidget() { return null; }
export function SearchButton(props: any) { return null; }
export function AccessibilityWidget(props: any) { return null; }
