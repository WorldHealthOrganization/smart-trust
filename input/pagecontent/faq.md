### Overview

{% include discover-cards.html %}

Find answers to common questions about the WHO Global Digital Health Certification Network (GDHCN), including how the network works, who can participate, how to join and what technical arrangements are required.

Choose a category to go straight to its questions, then select a question to see its answer.

<nav class="gdhcn-faq-nav" aria-label="FAQ categories">
<a href="#about">About the GDHCN</a>
<a href="#participation">Participation and governance</a>
<a href="#joining">Joining the GDHCN</a>
<a href="#certificate-authorities" class="gdhcn-faq-featured">Certificate Authorities and technical requirements</a>
<a href="#verification">Certificates and verification</a>
<a href="#resources">Technical resources and support</a>
</nav>

<a name="faqs"> </a>

### About the GDHCN

<a name="about"> </a>

<div class="gdhcn-faq" markdown="1">

<details markdown="1">
<summary>What is the GDHCN?</summary>

The WHO Global Digital Health Certification Network (GDHCN) is a global trust network that enables participating countries and organizations to verify the authenticity and integrity of digital health certificates across jurisdictions.

The network uses common technical specifications and shared trust infrastructure to support interoperability between participating health systems.

[Learn more about the GDHCN](index.html)

</details>

<details markdown="1">
<summary>What types of digital health certificates can the GDHCN support?</summary>

The GDHCN is designed to support different digital health use cases through defined Trust Domains.

Examples include digital vaccination certificates, patient summaries and verifiable health professional credentials.

The availability of these applications depends on the establishment of applicable Trust Domains, technical specifications and participation arrangements.

[Explore GDHCN Trust Domains](trust_domains.html)

</details>

<details markdown="1">
<summary>Does WHO store personal health information through the GDHCN?</summary>

No. The GDHCN does not operate as a central repository of individual health certificates or personal health records.

The network supports the distribution of trusted public keys and related trust information needed for digital signature verification.

GDHCN Participants remain responsible for managing personal health information within their respective jurisdictions and systems.

[Learn about ethics and data protection](ethical_principles.html)

</details>

<details markdown="1">
<summary>What is a Trust Domain?</summary>

A Trust Domain defines the use cases, business processes, technical specifications, and policy and regulatory requirements for a particular area of GDHCN participation.

GDHCN Participants may participate in Trust Domains according to the applicable onboarding and participation requirements.

[Explore Trust Domains](trust_domains.html)

</details>

</div>

### Participation and governance

<a name="participation"> </a>

<div class="gdhcn-faq" markdown="1">

<details markdown="1">
<summary>Who can participate in the GDHCN?</summary>

The GDHCN is open to eligible countries and organizations that meet the requirements outlined in the GDHCN Administrative and Operational Framework.

Eligible entities include WHO Member States, States Parties to the International Health Regulations, certain UN and intergovernmental organizations, and organizations officially delegated to perform eligible health-related functions.

[Read the Administrative and Operational Framework](GDHCN_Administrative_and_Operational_Framework.pdf)

</details>

<details markdown="1">
<summary>Is there a fee to join the GDHCN?</summary>

The GDHCN does not currently charge a participation fee.

However, participating organizations are responsible for costs associated with establishing, operating and maintaining their own technical infrastructure and meeting applicable requirements.

</details>

<details markdown="1">
<summary>What are the responsibilities of a GDHCN Participant?</summary>

GDHCN Participants must meet the applicable Terms of Participation and maintain the technical infrastructure and governance arrangements necessary for their participation.

They are responsible for their own systems, security arrangements, management of cryptographic keys, and compliance with applicable national laws and policies.

[Read the Administrative and Operational Framework](GDHCN_Administrative_and_Operational_Framework.pdf)

</details>

</div>

### Joining the GDHCN

<a name="joining"> </a>

<div class="gdhcn-faq" markdown="1">

<details markdown="1">
<summary>How can a country or organization join the GDHCN?</summary>

Eligible countries and organizations can apply by following the GDHCN onboarding process.

The process includes:

1. Confirming eligibility and identifying the relevant Trust Domain.
2. Submitting the required Letter of Application through an approved secure channel.
3. Completing the necessary administrative and technical preparations.
4. Conducting technical onboarding and user acceptance testing.
5. Completing the requirements for acceptance into the production environment.

Successful technical testing does not, by itself, constitute authorization to launch in production.

[Explore the GDHCN onboarding process](concepts_onboarding.html)

</details>

<details markdown="1">
<summary>What is the Letter of Application (LoA)?</summary>

The Letter of Application is a formal document submitted by an eligible applicant requesting participation in the GDHCN and a particular Trust Domain.

It includes information about the participant's designated representatives and the technical arrangements needed to establish trust with the GDHCN Trust Network Gateway.

The LoA must be submitted through one of the secure channels specified in the Administrative and Operational Framework.

</details>

<details markdown="1">
<summary>Can countries test their systems before joining the production environment?</summary>

Yes. The GDHCN provides testing environments to support technical onboarding and validation.

Participating organizations can use these environments to test connectivity, certificate management and relevant technical processes before completing production onboarding.

</details>

<details markdown="1">
<summary>What is required for production onboarding?</summary>

Production onboarding requires completion of the applicable administrative, governance and technical requirements, including the production Letter of Application, relevant public key information and successful technical preparations.

The formal production launch is subject to confirmation that all applicable requirements have been met.

[Explore the onboarding process](concepts_onboarding.html)

</details>

</div>

### Certificate Authorities and technical requirements

<a name="certificate-authorities"> </a>

<div class="gdhcn-faq" markdown="1">

<details markdown="1">
<summary>Who can serve as the Certificate Authority (CA) for a GDHCN Participant?</summary>

A Certificate Authority (CA) is an entity responsible for issuing and managing digital certificates that establish trust in cryptographic public keys.

Under the GDHCN Administrative and Operational Framework, a Certificate Authority may be operated by different types of organizations, including:

* A Ministry of Health.
* A government ministry or agency responsible for ICT or eGovernment services.
* A private-sector Certificate Authority.
* Another competent authority within the participant's jurisdiction.

**The Certificate Authority does not have to be the Ministry of Health.**

Each GDHCN Participant is responsible for determining the appropriate Certificate Authority arrangement in accordance with applicable national laws and policies.

The participant must identify, establish or coordinate with the relevant Certificate Authority, as appropriate, and ensure compliance with applicable GDHCN security and technical requirements.

WHO does not prescribe a particular institution that must serve as a country's Certificate Authority. However, the certificates and technical arrangements must satisfy the applicable GDHCN onboarding and trust requirements.

[Read the Certificate Governance documentation](concepts_certificate_governance.html)

</details>

<details markdown="1">
<summary>Does a GDHCN Participant need to establish a new Certificate Authority?</summary>

Not necessarily.

A GDHCN Participant may use an existing Certificate Authority or establish a dedicated one for GDHCN purposes, provided the arrangement meets applicable national laws and GDHCN technical requirements.

For document signing, GDHCN Participants must use an appropriate Signing Certificate Authority (SCA) to issue Document Signer Certificates (DSCs).

The GDHCN Certificate Governance specifications allow participants to use an existing CA or establish a dedicated SCA, which may be self-signed, subject to the applicable technical requirements.

The participant must provide the relevant SCA certificate(s) during onboarding and remains responsible for secure key management, certificate maintenance and renewal.

[Read the Certificate Governance documentation](concepts_certificate_governance.html)

</details>

<details markdown="1">
<summary>What is the difference between a Certificate Authority and a Document Signer?</summary>

A Certificate Authority issues and manages digital certificates that bind public keys to the relevant entities.

A Document Signer uses a private key to digitally sign digital health certificates.

The corresponding Document Signer Certificate allows a verifier to obtain the public key needed to verify those signatures.

For document-signing arrangements, the Signing Certificate Authority issues the Document Signer Certificates.

[Learn about Certificate Governance](concepts_certificate_governance.html)

</details>

<details markdown="1">
<summary>Can existing national PKI infrastructure be used for GDHCN?</summary>

Yes, where it meets the applicable GDHCN technical and security requirements.

Participants may build on existing national or organizational Public Key Infrastructure rather than establishing entirely new infrastructure.

The participant remains responsible for ensuring that the required certificate types, trust arrangements, key management and technical specifications are satisfied.

</details>

<details markdown="1">
<summary>Who is responsible for managing cryptographic keys and certificates?</summary>

Each GDHCN Participant is responsible for managing its own cryptographic keys, certificates and associated security arrangements.

The participant designates a Key Master Representative responsible for the management of its Public Key Infrastructure and relevant connections to the Trust Network Gateway.

The GDHCN Secretariat supports the registration and management of trust information according to the applicable technical specifications.

</details>

</div>

### Certificates and verification

<a name="verification"> </a>

<div class="gdhcn-faq" markdown="1">

<details markdown="1">
<summary>How does the GDHCN help verify digital health certificates?</summary>

An authorized issuer digitally signs a health certificate using a private key.

The holder can present the certificate to a verifier, which uses the corresponding trusted public key to check its digital signature.

The GDHCN enables participating systems to obtain the trusted public key information needed for verification across jurisdictions.

This does not require WHO to receive the personal health information contained in individual certificates.

</details>

<details markdown="1">
<summary>Does a verified digital signature mean a certificate is valid?</summary>

Not necessarily.

Digital signature verification helps confirm that the certificate was signed using a corresponding trusted key and that the signed information has not been altered.

Additional checks may be needed to determine whether the certificate meets applicable clinical, public health, policy or regulatory requirements.

</details>

<details markdown="1">
<summary>Does GDHCN replace national digital health systems?</summary>

No.

Countries and organizations retain responsibility for their national digital health systems, operational processes and relevant policies.

The GDHCN provides common trust infrastructure and specifications to support interoperability between participating systems.

</details>

<details markdown="1">
<summary>Can a certificate issued in one country be verified in another?</summary>

Yes, provided that the applicable trust arrangements and technical requirements are met.

A receiving system can use trusted public key information made available through the GDHCN to verify the digital signature on a certificate issued by another participating jurisdiction.

Recognition or acceptance of the certificate remains subject to the relevant legal, policy and Trust Domain requirements.

</details>

</div>

### Technical resources and support

<a name="resources"> </a>

<div class="gdhcn-faq" markdown="1">

<details markdown="1">
<summary>Where can I find technical specifications and implementation guidance?</summary>

Technical documentation is available in this guide, including information on:

* [GDHCN onboarding](concepts_onboarding.html).
* [Trust Domains](trust_domains.html).
* [Certificate Governance](concepts_certificate_governance.html).
* [Trust Network Gateway architecture](trust_network_gateway_architecture.html).
* [Digital certificate specifications](hcert_spec.html).
* [Implementation and testing resources](testing.html).

</details>

<details markdown="1">
<summary>How does the GDHCN support open-source collaboration?</summary>

The GDHCN uses open standards and open-source components to support interoperability and technical collaboration.

Technical specifications, implementation resources and source code are available through relevant repositories and documentation.

[Explore the WHO SMART Trust GitHub repository](https://github.com/WorldHealthOrganization/smart-trust)

</details>

<details markdown="1">
<summary>Where can I get support or ask additional questions?</summary>

For questions about participation, onboarding or GDHCN operations, contact the GDHCN Secretariat:

**[gdhcn-secretariat@who.int](mailto:gdhcn-secretariat@who.int)**

</details>

</div>
