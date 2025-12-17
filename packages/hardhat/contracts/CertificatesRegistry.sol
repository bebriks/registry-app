// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

contract CertificatesRegistry {
    struct Certificate {
        bytes32 certId;       
        address issuer;       
        address recipient;    
        uint256 issuedAt;     
        uint256 validUntil;   
        bool revoked;         
        bytes32 metaHash;     
    }

    address public owner;

    mapping(address => bool) public isIssuer;

    mapping(bytes32 => Certificate) private certificates;

    mapping(bytes32 => bool) private certificateExists;

    event IssuerStatusChanged(address indexed issuer, bool isActive);

    event CertificateIssued(
        bytes32 indexed certId,
        address indexed issuer,
        address indexed recipient,
        uint256 validUntil,
        bytes32 metaHash
    );

    event CertificateRevoked(
        bytes32 indexed certId,
        address indexed issuer
    );

    modifier onlyOwner() {
        require(msg.sender == owner, "Not contract owner");
        _;
    }

    modifier onlyIssuer() {
        require(isIssuer[msg.sender], "Not authorized issuer");
        _;
    }

    constructor() {
        owner = msg.sender;
        isIssuer[msg.sender] = true;
        emit IssuerStatusChanged(msg.sender, true);
    }

    function addIssuer(address issuer) external onlyOwner {
        require(issuer != address(0), "Zero address");
        require(!isIssuer[issuer], "Already issuer");

        isIssuer[issuer] = true;
        emit IssuerStatusChanged(issuer, true);
    }

    function removeIssuer(address issuer) external onlyOwner {
        require(isIssuer[issuer], "Not issuer");

        isIssuer[issuer] = false;
        emit IssuerStatusChanged(issuer, false);
    }

    function issueCertificate(
        bytes32 certId,
        address recipient,
        uint256 validUntil,
        bytes32 metaHash
    ) external onlyIssuer {
        require(certId != bytes32(0), "Empty certId");
        require(recipient != address(0), "Zero recipient");
        require(!certificateExists[certId], "Certificate already exists");

        if (validUntil != 0) {
            require(validUntil > block.timestamp, "validUntil must be in future");
        }

        certificates[certId] = Certificate({
            certId: certId,
            issuer: msg.sender,
            recipient: recipient,
            issuedAt: block.timestamp,
            validUntil: validUntil,
            revoked: false,
            metaHash: metaHash
        });

        certificateExists[certId] = true;

        emit CertificateIssued(
            certId,
            msg.sender,
            recipient,
            validUntil,
            metaHash
        );
    }

    function revokeCertificate(bytes32 certId) external onlyIssuer {
        require(certificateExists[certId], "Certificate not found");

        Certificate storage cert = certificates[certId];

        require(!cert.revoked, "Already revoked");
        require(cert.issuer == msg.sender, "Not certificate issuer");

        cert.revoked = true;

        emit CertificateRevoked(certId, msg.sender);
    }

    function getCertificate(bytes32 certId)
        external
        view
        returns (
            bytes32 _certId,
            address _issuer,
            address _recipient,
            uint256 _issuedAt,
            uint256 _validUntil,
            bool _revoked,
            bytes32 _metaHash,
            bool _exists
        )
    {
        if (!certificateExists[certId]) {
            return (
                bytes32(0),
                address(0),
                address(0),
                0,
                0,
                false,
                bytes32(0),
                false
            );
        }

        Certificate storage cert = certificates[certId];

        return (
            cert.certId,
            cert.issuer,
            cert.recipient,
            cert.issuedAt,
            cert.validUntil,
            cert.revoked,
            cert.metaHash,
            true
        );
    }

    function isCertificateValid(bytes32 certId) public view returns (bool isValid) {
        if (!certificateExists[certId]) {
            return false;
        }

        Certificate storage cert = certificates[certId];

        if (cert.revoked) {
            return false;
        }

        if (cert.validUntil != 0 && cert.validUntil < block.timestamp) {
            return false;
        }

        return true;
    }

    function getCertificateStatus(bytes32 certId)
        external
        view
        returns (
            bool exists,
            bool valid,
            bool revoked,
            uint256 validUntil
        )
    {
        exists = certificateExists[certId];

        if (!exists) {
            return (false, false, false, 0);
        }

        Certificate storage cert = certificates[certId];

        revoked = cert.revoked;
        validUntil = cert.validUntil;
        valid = isCertificateValid(certId);
    }
}