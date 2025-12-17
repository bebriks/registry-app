// packages/hardhat/deploy/01_deploy_certificatesRegistry.ts
import { HardhatRuntimeEnvironment } from "hardhat/types";
import { DeployFunction } from "hardhat-deploy/types";

const deployCertificatesRegistry: DeployFunction = async function (
  hre: HardhatRuntimeEnvironment,
) {
  const { deployments, getNamedAccounts } = hre;
  const { deploy, log } = deployments;

  const { deployer } = await getNamedAccounts();

  log("----------------------------------------------------");
  log("Deploying CertificatesRegistry contract...");

  const certificatesRegistry = await deploy("CertificatesRegistry", {
    from: deployer,
    args: [],
    log: true,
    autoMine: true,
  });

  log(
    `CertificatesRegistry deployed at address: ${certificatesRegistry.address}`,
  );
  log("----------------------------------------------------");
};

export default deployCertificatesRegistry;
deployCertificatesRegistry.tags = ["CertificatesRegistry"];