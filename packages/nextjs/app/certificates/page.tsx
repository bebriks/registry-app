"use client";

import { useEffect, useState, FormEvent } from "react";
import { keccak256, stringToBytes, zeroHash } from "viem";
import { useDeployedContractInfo } from "~~/hooks/scaffold-eth";
import { usePublicClient } from "wagmi";

type StatusData = {
  exists: boolean;
  valid: boolean;
  revoked: boolean;
  validUntil: bigint;
};

type CertificateData = {
  issuer: string;
  recipient: string;
  issuedAt: bigint;
  validUntil: bigint;
  revoked: boolean;
  metaHash: string;
};

const CertificatesStatusPage = () => {
  const [inputId, setInputId] = useState("");
  const [submittedId, setSubmittedId] = useState("");

  const [isLoading, setIsLoading] = useState(false);
  const [statusData, setStatusData] = useState<StatusData | null>(null);
  const [certificateData, setCertificateData] = useState<CertificateData | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);

  // Информация о деплоенном контракте (адрес + ABI) из Scaffold-ETH
  const { data: deployedContract } = useDeployedContractInfo("CertificatesRegistry");
  const publicClient = usePublicClient();

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = inputId.trim();
    if (!trimmed) return;
    setSubmittedId(trimmed);
  };

  useEffect(() => {
    const loadData = async () => {
      if (!submittedId) return;
      if (!deployedContract || !publicClient) {
        setErrorText(
          "Контракт CertificatesRegistry не найден для текущей сети. Проверьте деплой и сеть в MetaMask.",
        );
        return;
      }

      setIsLoading(true);
      setErrorText(null);
      setStatusData(null);
      setCertificateData(null);

      try {
        const certIdBytes32 = keccak256(stringToBytes(submittedId));

        // 1) Читаем статус
        const status = (await publicClient.readContract({
          address: deployedContract.address,
          abi: deployedContract.abi,
          functionName: "getCertificateStatus",
          args: [certIdBytes32],
        })) as [boolean, boolean, boolean, bigint];

        const [exists, valid, revoked, validUntil] = status;
        setStatusData({ exists, valid, revoked, validUntil });

        if (!exists) {
          return;
        }

        // 2) Читаем подробные данные сертификата
        const certTuple = (await publicClient.readContract({
          address: deployedContract.address,
          abi: deployedContract.abi,
          functionName: "getCertificate",
          args: [certIdBytes32],
        })) as [
          `0x${string}`,
          string,
          string,
          bigint,
          bigint,
          boolean,
          `0x${string}`,
          boolean,
        ];

        const [, issuer, recipient, issuedAt, certValidUntil, certRevoked, metaHash] =
          certTuple;

        setCertificateData({
          issuer,
          recipient,
          issuedAt,
          validUntil: certValidUntil,
          revoked: certRevoked,
          metaHash,
        });
      } catch (err: any) {
        console.error(err);
        setErrorText(
          err?.reason ||
            err?.message ||
            "Ошибка при чтении данных из смарт-контракта. Проверьте сеть и подключение кошелька.",
        );
      } finally {
        setIsLoading(false);
      }
    };

    void loadData();
  }, [submittedId, deployedContract, publicClient]);

  const formatTimestamp = (ts?: bigint) => {
    if (!ts || ts === 0n) return "Бессрочно / не задано";
    const asNumber = Number(ts);
    if (!asNumber) return "Некорректная дата";
    return new Date(asNumber * 1000).toLocaleString();
  };

  const exists = statusData?.exists;
  const valid = statusData?.valid;
  const revoked = statusData?.revoked;

  const issuer = certificateData?.issuer;
  const recipient = certificateData?.recipient;
  const issuedAt = certificateData?.issuedAt;
  const fullValidUntil = certificateData?.validUntil;
  const fullRevoked = certificateData?.revoked;
  const metaHash = certificateData?.metaHash ?? zeroHash;

  return (
    <div className="flex flex-col gap-6 p-6 max-w-3xl mx-auto">
      <h1 className="text-2xl font-bold">Проверка подлинности сертификата</h1>

      <p className="text-sm text-gray-600">
        Введите строковый идентификатор сертификата (например,{" "}
        <span className="font-mono">CERT-001</span>). На основе этой строки вычисляется
        хэш (bytes32), по которому DApp запрашивает информацию из смарт-контракта{" "}
        <span className="font-mono">CertificatesRegistry</span>.
      </p>

      <form
        onSubmit={handleSearch}
        className="flex flex-col md:flex-row gap-3 items-stretch"
      >
        <input
          type="text"
          className="flex-1 border rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-500"
          placeholder="Например: CERT-001"
          value={inputId}
          onChange={e => setInputId(e.target.value)}
        />
        <button
          type="submit"
          className="px-4 py-2 rounded-lg text-sm font-medium bg-blue-600 text-white hover:bg-blue-700 disabled:bg-gray-400"
          disabled={!inputId.trim()}
        >
          Проверить
        </button>
      </form>

      {!submittedId && (
        <div className="text-sm text-gray-500">
          Введите ID сертификата и нажмите «Проверить», чтобы получить данные из
          блокчейна.
        </div>
      )}

      {submittedId && (
        <div className="border rounded-xl p-4 bg-white shadow-sm">
          <h2 className="text-lg font-semibold mb-2">
            Результат проверки для ID:{" "}
            <span className="font-mono">{submittedId}</span>
          </h2>

          {isLoading && <div className="text-sm text-gray-500">Загрузка данных…</div>}

          {errorText && !isLoading && (
            <div className="text-sm text-red-600 whitespace-pre-line">{errorText}</div>
          )}

          {!isLoading && !errorText && exists === false && (
            <div className="text-sm text-red-600">
              Сертификат с таким идентификатором не найден в реестре.
            </div>
          )}

          {!isLoading && !errorText && exists && (
            <div className="flex flex-col gap-3 text-sm">
              <div className="flex gap-2 items-center">
                <span className="font-medium">Статус:</span>
                {valid ? (
                  <span className="px-2 py-1 rounded-full bg-green-100 text-green-700 text-xs">
                    Действителен
                  </span>
                ) : revoked ? (
                  <span className="px-2 py-1 rounded-full bg-red-100 text-red-700 text-xs">
                    Отозван
                  </span>
                ) : (
                  <span className="px-2 py-1 rounded-full bg-yellow-100 text-yellow-700 text-xs">
                    Недействителен
                  </span>
                )}
              </div>

              <div>
                <span className="font-medium">Эмитент (issuer):</span>
                <div className="font-mono break-all">{issuer ?? "—"}</div>
              </div>

              <div>
                <span className="font-medium">Получатель (recipient):</span>
                <div className="font-mono break-all">{recipient ?? "—"}</div>
              </div>

              <div>
                <span className="font-medium">Дата выдачи:</span>{" "}
                {formatTimestamp(issuedAt)}
              </div>

              <div>
                <span className="font-medium">Действителен до:</span>{" "}
                {formatTimestamp(fullValidUntil)}
              </div>

              <div>
                <span className="font-medium">Отозван:</span>{" "}
                {fullRevoked ? "Да" : "Нет"}
              </div>

              <div>
                <span className="font-medium">metaHash:</span>
                <div className="font-mono break-all text-xs">{metaHash}</div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default CertificatesStatusPage;