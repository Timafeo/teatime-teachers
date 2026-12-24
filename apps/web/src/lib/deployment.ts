export type DeploymentMode = "central" | "local";

export function deploymentMode(): DeploymentMode {
  return process.env.DEPLOYMENT_MODE === "local" ? "local" : "central";
}

export function billingEnabled() {
  if (deploymentMode() === "local") return false;
  return process.env.BILLING_ENABLED === "true";
}

export function isCentralDeployment() {
  return deploymentMode() === "central";
}

export function isLocalDeployment() {
  return deploymentMode() === "local";
}
