// packages/hardhat/test/CertificatesRegistry.ts
import { expect } from "chai";
import { deployments, ethers } from "hardhat";
import { CertificatesRegistry } from "../typechain-types";

describe("CertificatesRegistry", function () {
  let certificatesRegistry: CertificatesRegistry;
  let deployerAddress: string;
  let otherAddress: string;

  let deployerSigner: any;
  let otherSigner: any;

  // Перед каждым тестом деплоим свежий контракт через hardhat-deploy
  beforeEach(async () => {
    // Запускаем все скрипты деплоя с тегом "CertificatesRegistry"
    await deployments.fixture(["CertificatesRegistry"]);

    const signers = await ethers.getSigners();
    deployerSigner = signers[0];
    otherSigner = signers[1];

    deployerAddress = await deployerSigner.getAddress();
    otherAddress = await otherSigner.getAddress();

    // Получаем инстанс контракта по имени (как в deploy-скрипте)
    certificatesRegistry = await ethers.getContract<CertificatesRegistry>(
      "CertificatesRegistry",
      deployerSigner,
    );
  });

  // ---------------------------------------------------------------------------
  // Вспомогательные данные для тестов
  // ---------------------------------------------------------------------------

  function makeCertId(id: string): string {
    // ethers v6: используем top-level функции вместо ethers.utils.*
    return ethers.keccak256(ethers.toUtf8Bytes(id));
  }

  const ZERO_BYTES32 = ethers.ZeroHash;

  // ---------------------------------------------------------------------------
  // Тест 1: успешная выдача сертификата авторизованным эмитентом
  // ---------------------------------------------------------------------------

  it("allows an authorized issuer (deployer) to issue a certificate", async () => {
    const certId = makeCertId("CERT-001");
    const recipient = otherAddress;
    const validUntil = 0; // 0 — бессрочный сертификат
    const metaHash = makeCertId("META-001");

    // Убеждаемся, что до выдачи сертификата он отсутствует и невалиден
    const statusBefore = await certificatesRegistry.getCertificateStatus(certId);
    expect(statusBefore.exists).to.equal(false);
    expect(statusBefore.valid).to.equal(false);

    // Выдаём сертификат от имени deployer'а (он уже эмитент по умолчанию)
    await certificatesRegistry.issueCertificate(
      certId,
      recipient,
      validUntil,
      metaHash,
    );

    // Проверяем состояние после выдачи
    const [
      storedCertId,
      issuer,
      storedRecipient,
      issuedAt,
      storedValidUntil,
      revoked,
      storedMetaHash,
      exists,
    ] = await certificatesRegistry.getCertificate(certId);

    expect(exists).to.equal(true);
    expect(storedCertId).to.equal(certId);
    expect(issuer).to.equal(deployerAddress);
    expect(storedRecipient).to.equal(recipient);
    expect(issuedAt).to.be.gt(0);
    expect(storedValidUntil).to.equal(validUntil);
    expect(revoked).to.equal(false);
    expect(storedMetaHash).to.equal(metaHash);

    // Проверяем, что сертификат считается действительным
    const isValid = await certificatesRegistry.isCertificateValid(certId);
    expect(isValid).to.equal(true);
  });

  // ---------------------------------------------------------------------------
  // Тест 2: проверка эмиссии события CertificateIssued
  // ---------------------------------------------------------------------------

  it("emits CertificateIssued event on successful certificate issuance", async () => {
    const certId = makeCertId("CERT-002");
    const recipient = otherAddress;
    const validUntil = 0;
    const metaHash = makeCertId("META-002");

    await expect(
      certificatesRegistry.issueCertificate(
        certId,
        recipient,
        validUntil,
        metaHash,
      ),
    )
      .to.emit(certificatesRegistry, "CertificateIssued")
      .withArgs(certId, deployerAddress, recipient, validUntil, metaHash);
  });

  // ---------------------------------------------------------------------------
  // Тест 3: ошибочный сценарий — неэмитент пытается выдать сертификат
  // ---------------------------------------------------------------------------

  it("reverts when a non-issuer tries to issue a certificate", async () => {
    const certId = makeCertId("CERT-003");
    const recipient = deployerAddress;
    const validUntil = 0;
    const metaHash = makeCertId("META-003");

    // Подключаем контракт к другому аккаунту, который не является эмитентом
    const registryAsOther = certificatesRegistry.connect(otherSigner);

    await expect(
      registryAsOther.issueCertificate(
        certId,
        recipient,
        validUntil,
        metaHash,
      ),
    ).to.be.revertedWith("Not authorized issuer");
  });

  // ---------------------------------------------------------------------------
  // Тест 4: ошибочный сценарий — повторная выдача сертификата с тем же certId
  // ---------------------------------------------------------------------------

  it("reverts when trying to issue certificate with duplicate certId", async () => {
    const certId = makeCertId("CERT-004");
    const recipient = otherAddress;
    const validUntil = 0;
    const metaHash = makeCertId("META-004");

    // Первая успешная выдача
    await certificatesRegistry.issueCertificate(
      certId,
      recipient,
      validUntil,
      metaHash,
    );

    // Повторная выдача с тем же certId должна упасть по require
    await expect(
      certificatesRegistry.issueCertificate(
        certId,
        recipient,
        validUntil,
        metaHash,
      ),
    ).to.be.revertedWith("Certificate already exists");
  });

  // ---------------------------------------------------------------------------
  // Тест 5: отзыв сертификата и проверка статуса
  // ---------------------------------------------------------------------------

  it("allows issuer to revoke certificate and updates validity status", async () => {
    const certId = makeCertId("CERT-005");
    const recipient = otherAddress;
    const validUntil = 0;
    const metaHash = makeCertId("META-005");

    // Выдаём сертификат
    await certificatesRegistry.issueCertificate(
      certId,
      recipient,
      validUntil,
      metaHash,
    );

    // Убеждаемся, что он валиден
    expect(await certificatesRegistry.isCertificateValid(certId)).to.equal(true);

    // Отзываем сертификат
    await expect(certificatesRegistry.revokeCertificate(certId))
      .to.emit(certificatesRegistry, "CertificateRevoked")
      .withArgs(certId, deployerAddress);

    // После отзыва сертификат не должен считаться валидным
    const isValidAfter = await certificatesRegistry.isCertificateValid(certId);
    expect(isValidAfter).to.equal(false);

    const status = await certificatesRegistry.getCertificateStatus(certId);
    expect(status.exists).to.equal(true);
    expect(status.revoked).to.equal(true);
    expect(status.valid).to.equal(false);
  });

  // ---------------------------------------------------------------------------
  // Тест 6: ошибочный сценарий — повторный отзыв уже отозванного сертификата
  // ---------------------------------------------------------------------------

  it("reverts when trying to revoke already revoked certificate", async () => {
    const certId = makeCertId("CERT-006");
    const recipient = otherAddress;
    const validUntil = 0;
    const metaHash = makeCertId("META-006");

    await certificatesRegistry.issueCertificate(
      certId,
      recipient,
      validUntil,
      metaHash,
    );

    await certificatesRegistry.revokeCertificate(certId);

    await expect(
      certificatesRegistry.revokeCertificate(certId),
    ).to.be.revertedWith("Already revoked");
  });

  // ---------------------------------------------------------------------------
  // Тест 7 (дополнительно): getCertificate для несуществующего certId
  // ---------------------------------------------------------------------------

  it("returns empty data and exists=false for non-existing certificate", async () => {
    const unknownCertId = makeCertId("UNKNOWN-CERT");

    const [
      storedCertId,
      issuer,
      storedRecipient,
      issuedAt,
      validUntil,
      revoked,
      metaHash,
      exists,
    ] = await certificatesRegistry.getCertificate(unknownCertId);

    expect(storedCertId).to.equal(ZERO_BYTES32);
    expect(issuer).to.equal(ethers.ZeroAddress);
    expect(storedRecipient).to.equal(ethers.ZeroAddress);
    expect(issuedAt).to.equal(0);
    expect(validUntil).to.equal(0);
    expect(revoked).to.equal(false);
    expect(metaHash).to.equal(ZERO_BYTES32);
    expect(exists).to.equal(false);

    const status = await certificatesRegistry.getCertificateStatus(
      unknownCertId,
    );
    expect(status.exists).to.equal(false);
    expect(status.valid).to.equal(false);
  });
});