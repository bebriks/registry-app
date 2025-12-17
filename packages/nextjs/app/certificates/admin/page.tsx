"use client";

import { useState, FormEvent } from "react";
import { keccak256, stringToBytes, zeroHash } from "viem";
import { useDeployedContractInfo } from "~~/hooks/scaffold-eth";
import { useWalletClient } from "wagmi";

const CertificatesAdminPage = () => {
  // Информация о деплоенном контракте (адрес + ABI)
  const { data: deployedContract } = useDeployedContractInfo("CertificatesRegistry");
  const { data: walletClient } = useWalletClient();

  // Поля формы для выдачи
  const [issueId, setIssueId] = useState("");
  const [issueRecipient, setIssueRecipient] = useState("");
  const [issueValidUntil, setIssueValidUntil] = useState("");
  const [issueMeta, setIssueMeta] = useState("");

  // Поле для отзыва
  const [revokeId, setRevokeId] = useState("");

  // Статусы
  const [issueStatus, setIssueStatus] = useState<string | null>(null);
  const [revokeStatus, setRevokeStatus] = useState<string | null>(null);
  const [isIssueBusy, setIsIssueBusy] = useState(false);
  const [isRevokeBusy, setIsRevokeBusy] = useState(false);

  const handleIssue = async (e: FormEvent) => {
    e.preventDefault();
    setIssueStatus(null);

    try {
      if (!issueId.trim()) throw new Error("Укажите ID сертификата");
      if (!issueRecipient.trim()) throw new Error("Укажите адрес получателя");

      if (!deployedContract) {
        throw new Error(
          "Контракт CertificatesRegistry не найден для текущей сети. Сначала выполните деплой (yarn deploy) и убедитесь, что MetaMask подключён к нужной сети.",
        );
      }

      if (!walletClient) {
        throw new Error("Кошелёк не подключён. Подключите MetaMask к приложению.");
      }

      const certIdBytes32 = keccak256(stringToBytes(issueId.trim()));
      const metaHash =
        issueMeta.trim().length > 0
          ? keccak256(stringToBytes(issueMeta.trim()))
          : zeroHash;

      const validUntilSeconds = issueValidUntil.trim()
        ? BigInt(issueValidUntil.trim())
        : 0n;

      setIsIssueBusy(true);
      setIssueStatus("Отправка транзакции на выдачу сертификата…");

      const txHash = await walletClient.writeContract({
        address: deployedContract.address,
        abi: deployedContract.abi,
        functionName: "issueCertificate",
        args: [certIdBytes32, issueRecipient.trim(), validUntilSeconds, metaHash],
      });

      setIssueStatus(
        `Сертификат успешно выдан. Транзакция отправлена в сеть: ${txHash}`,
      );
    } catch (err: any) {
      console.error(err);
      setIssueStatus(
        err?.reason ||
          err?.message ||
          "Ошибка при выдаче сертификата. Проверьте права и введённые данные.",
      );
    } finally {
      setIsIssueBusy(false);
    }
  };

  const handleRevoke = async (e: FormEvent) => {
    e.preventDefault();
    setRevokeStatus(null);

    try {
      if (!revokeId.trim()) throw new Error("Укажите ID сертификата для отзыва");

      if (!deployedContract) {
        throw new Error(
          "Контракт CertificatesRegistry не найден для текущей сети. Сначала выполните деплой (yarn deploy).",
        );
      }

      if (!walletClient) {
        throw new Error("Кошелёк не подключён. Подключите MetaMask к приложению.");
      }

      const certIdBytes32 = keccak256(stringToBytes(revokeId.trim()));

      setIsRevokeBusy(true);
      setRevokeStatus("Отправка транзакции на отзыв сертификата…");

      const txHash = await walletClient.writeContract({
        address: deployedContract.address,
        abi: deployedContract.abi,
        functionName: "revokeCertificate",
        args: [certIdBytes32],
      });

      setRevokeStatus(
        `Сертификат успешно отозван. Транзакция отправлена в сеть: ${txHash}`,
      );
    } catch (err: any) {
      console.error(err);
      setRevokeStatus(
        err?.reason ||
          err?.message ||
          "Ошибка при отзыве сертификата. Проверьте права и статус сертификата.",
      );
    } finally {
      setIsRevokeBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-8 p-6 max-w-3xl mx-auto">
      <h1 className="text-2xl font-bold">Управление реестром сертификатов</h1>

      <p className="text-sm text-gray-600">
        На этой странице уполномоченный эмитент может выдавать и отзывать сертификаты.
        Для работы необходим подключенный кошелёк MetaMask и развернутый контракт{" "}
        <span className="font-mono">CertificatesRegistry</span> в текущей сети.
      </p>

      {/* Выдача сертификата */}
      <section className="border rounded-xl p-4 bg-white shadow-sm flex flex-col gap-4">
        <h2 className="text-lg font-semibold">Выдача сертификата</h2>

        <form onSubmit={handleIssue} className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium">
              ID сертификата (строка, будет захеширована в bytes32)
            </label>
            <input
              type="text"
              className="border rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Например: CERT-001"
              value={issueId}
              onChange={e => setIssueId(e.target.value)}
            />
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium">Адрес получателя (recipient)</label>
            <input
              type="text"
              className="border rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-500 font-mono"
              placeholder="0x..."
              value={issueRecipient}
              onChange={e => setIssueRecipient(e.target.value)}
            />
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium">
              Срок действия (Unix timestamp, секунды; 0 — бессрочно)
            </label>
            <input
              type="text"
              className="border rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Например: 0 или 1924992000"
              value={issueValidUntil}
              onChange={e => setIssueValidUntil(e.target.value)}
            />
            <span className="text-xs text-gray-500">
              В учебном проекте время можно задавать вручную в формате Unix timestamp.
            </span>
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium">
              Метаданные (строка, будет преобразована в metaHash)
            </label>
            <input
              type="text"
              className="border rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Например: номер документа или ссылочный ID"
              value={issueMeta}
              onChange={e => setIssueMeta(e.target.value)}
            />
          </div>

          <button
            type="submit"
            className="mt-2 px-4 py-2 rounded-lg text-sm font-medium bg-green-600 text-white hover:bg-green-700 disabled:bg-gray-400"
            disabled={isIssueBusy}
          >
            {isIssueBusy ? "Отправка транзакции…" : "Выдать сертификат"}
          </button>
        </form>

        {issueStatus && (
          <div className="text-xs mt-2 text-gray-700 whitespace-pre-line">
            {issueStatus}
          </div>
        )}
      </section>

      {/* Отзыв сертификата */}
      <section className="border rounded-xl p-4 bg-white shadow-sm flex flex-col gap-4">
        <h2 className="text-lg font-semibold">Отзыв сертификата</h2>

        <form onSubmit={handleRevoke} className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium">
              ID сертификата для отзыва (строка, будет захеширована в bytes32)
            </label>
            <input
              type="text"
              className="border rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Например: CERT-001"
              value={revokeId}
              onChange={e => setRevokeId(e.target.value)}
            />
          </div>

          <button
            type="submit"
            className="mt-2 px-4 py-2 rounded-lg text-sm font-medium bg-red-600 text-white hover:bg-red-700 disabled:bg-gray-400"
            disabled={isRevokeBusy}
          >
            {isRevokeBusy ? "Отправка транзакции…" : "Отозвать сертификат"}
          </button>
        </form>

        {revokeStatus && (
          <div className="text-xs mt-2 text-gray-700 whitespace-pre-line">
            {revokeStatus}
          </div>
        )}
      </section>
    </div>
  );
};

export default CertificatesAdminPage;