### Overview

{% include discover-cards.html %}

Understanding a few key concepts can help explain how the WHO Global Digital Health Certification Network (GDHCN) works, who is involved and how digital health certificates can be trusted and verified across jurisdictions.

Explore the essential concepts below.

### People and roles

Different people, organizations and systems are involved in issuing, holding and verifying digital health certificates.

<div class="gdhcn-cards gdhcn-cards-3" markdown="1">
<div class="gdhcn-card" markdown="1">

<span class="gdhcn-icon" aria-hidden="true">🏛️</span>

<strong class="gdhcn-card-title">Issuer</strong>

An authorized system that generates a digital health certificate and makes it available to an individual. The certificate is digitally signed by the issuer or an authorized signing service.

</div>
<div class="gdhcn-card" markdown="1">

<span class="gdhcn-icon" aria-hidden="true">🧑</span>

<strong class="gdhcn-card-title">Holder</strong>

An individual who receives and holds a digital health certificate and may choose to share it with another party.

</div>
<div class="gdhcn-card" markdown="1">

<span class="gdhcn-icon" aria-hidden="true">🔍</span>

<strong class="gdhcn-card-title">Receiver / Verifier</strong>

A system authorized to receive a digital health certificate and verify its digital signature. Depending on the use case, the receiving organization may also assess the certificate against applicable requirements.

</div>
</div>

#### How do these roles work together?

<div class="gdhcn-flow" markdown="1">
<div class="gdhcn-flow-box" markdown="1">

**Issuer**

Creates and signs the certificate

</div>
<div class="gdhcn-flow-arrow" aria-hidden="true">&#8594;</div>
<div class="gdhcn-flow-box gdhcn-flow-hub" markdown="1">

**Holder**

Receives and presents it

</div>
<div class="gdhcn-flow-arrow" aria-hidden="true">&#8594;</div>
<div class="gdhcn-flow-box gdhcn-flow-end" markdown="1">

**Receiver / Verifier**

Verifies the digital signature

</div>
</div>

An authorized issuer generates a digital health certificate for the holder. When required, the holder can present the certificate to a receiver or verifier, which checks its authenticity and integrity.

For a practical example, see [A verification, step by step](verification_steps.html).

### Digital certificates and verification

Digital health certificates use digital signatures and cryptographic keys to support trusted verification.

<div class="gdhcn-cards gdhcn-cards-2" markdown="1">
<div class="gdhcn-card" markdown="1">

<span class="gdhcn-icon" aria-hidden="true">📄</span>

<strong class="gdhcn-card-title">Verifiable Digital Health Certificate</strong>

A digital health document, such as a vaccination certificate, that follows defined standards and contains or is associated with a digital signature that can be checked to verify its origin and integrity.

</div>
<div class="gdhcn-card" markdown="1">

<span class="gdhcn-icon" aria-hidden="true">✍️</span>

<strong class="gdhcn-card-title">Digital signature</strong>

A cryptographic mechanism used to confirm that information was signed using a particular private key and has not been altered since signing.

</div>
<div class="gdhcn-card" markdown="1">

<span class="gdhcn-icon" aria-hidden="true">🔐</span>

<strong class="gdhcn-card-title">Private key</strong>

A confidential cryptographic key used by an authorized signer to create digital signatures. It must be securely protected and is not shared with verifiers.

</div>
<div class="gdhcn-card" markdown="1">

<span class="gdhcn-icon" aria-hidden="true">🔑</span>

<strong class="gdhcn-card-title">Public key</strong>

A cryptographic key corresponding to a private key. It can be shared with verifiers to check digital signatures without revealing the private key.

</div>
</div>

#### How do digital signatures work?

<div class="gdhcn-flow gdhcn-flow-vertical" markdown="1">
<div class="gdhcn-flow-box" markdown="1">

**Authorized issuer**

</div>
<div class="gdhcn-flow-link">Uses private key</div>
<div class="gdhcn-flow-box" markdown="1">

**Digitally signed health certificate**

</div>
<div class="gdhcn-flow-link">Presented by holder</div>
<div class="gdhcn-flow-box" markdown="1">

**Verifier**

</div>
<div class="gdhcn-flow-link">Uses trusted public key</div>
<div class="gdhcn-flow-box gdhcn-flow-end" markdown="1">

**Digital signature verified**

</div>
</div>

**Why is this important?**

Digital signatures help establish that a certificate was signed using the corresponding private key and that its signed contents have not been altered.

The private key remains protected by the authorized signer, while the public key can be shared with verifiers.

**Authenticity versus validity**

A successful digital signature verification does not automatically mean a certificate meets all applicable health, clinical, policy or regulatory requirements. Additional checks may be needed to determine whether the certificate is valid and acceptable for a particular purpose.

For a more detailed explanation, see [A verification, step by step](verification_steps.html).

### Trust and infrastructure

The GDHCN provides shared trust infrastructure that enables participating countries and organizations to verify digital health certificates across jurisdictions.

<div class="gdhcn-cards gdhcn-cards-3" markdown="1">
<div class="gdhcn-card" markdown="1">

<span class="gdhcn-icon" aria-hidden="true">🌐</span>

<strong class="gdhcn-card-title">GDHCN Trust Network</strong>

A network comprising the GDHCN Secretariat and participating countries and organizations that supports trusted verification and use of digital health certificates across jurisdictions.

</div>
<div class="gdhcn-card" markdown="1">

<span class="gdhcn-icon" aria-hidden="true">🤝</span>

<strong class="gdhcn-card-title">GDHCN Participant</strong>

A country or eligible organization that has completed the GDHCN onboarding process and participates in the network according to the applicable Terms of Participation. Participants maintain the required technical infrastructure and governance arrangements.

</div>
<div class="gdhcn-card" markdown="1">

<span class="gdhcn-icon" aria-hidden="true">🗂️</span>

<strong class="gdhcn-card-title">Trust Domain</strong>

A defined area of participation within the GDHCN, with specific use cases and business processes, technical specifications, and policy or regulatory requirements.

</div>
<div class="gdhcn-card" markdown="1">

<span class="gdhcn-icon" aria-hidden="true">🖧</span>

<strong class="gdhcn-card-title">Trust Network Gateway (TNG)</strong>

The shared technical infrastructure that supports management and distribution of trusted public keys and related information between participating systems.

</div>
<div class="gdhcn-card" markdown="1">

<span class="gdhcn-icon" aria-hidden="true">📜</span>

<strong class="gdhcn-card-title">Trust List</strong>

A collection of trusted public keys or related certificates that verification systems can use to check digital signatures.

</div>
<div class="gdhcn-card" markdown="1">

<span class="gdhcn-icon" aria-hidden="true">🗝️</span>

<strong class="gdhcn-card-title">Public Key Infrastructure (PKI)</strong>

The systems, policies and processes used to manage cryptographic keys and digital certificates that support digital trust.

</div>
</div>

#### How does the GDHCN establish trust?

<div class="gdhcn-flow gdhcn-flow-vertical" markdown="1">
<div class="gdhcn-flow-box" markdown="1">

**Participant in Country A**

Makes trusted public key information available

</div>
<div class="gdhcn-flow-arrow" aria-hidden="true">&#8594;</div>
<div class="gdhcn-flow-box gdhcn-flow-hub" markdown="1">

**GDHCN Trust Network Gateway**

Makes trust information available to participants

</div>
<div class="gdhcn-flow-arrow" aria-hidden="true">&#8594;</div>
<div class="gdhcn-flow-box gdhcn-flow-end" markdown="1">

**Participant in Country B**

Verifier uses trusted public keys

</div>
</div>

**Why is this important?**

Countries and organizations may use different digital health information systems. The GDHCN provides common trust infrastructure through which participating systems can access the trusted public keys needed to verify digital signatures across jurisdictions.

Participating organizations remain responsible for their own systems and for decisions about whether to accept and use digital health certificates.

**The GDHCN does not centrally store individual health certificates or personal health records.**

For more information:

* [Trust Domains](trust_domains.html)
* [Trust Network Gateway Architecture](trust_network_gateway_architecture.html)

### Explore more concepts

The concepts above provide a simple introduction to how the GDHCN works. For more detailed technical, operational and governance terminology, visit the GDHCN Concepts Library. The library includes definitions related to:

* Document Signers and Document Signer Certificates.
* Certificate Authorities and trust anchors.
* Technical infrastructure and key management.
* Terms of Participation and onboarding.
* Participant roles and representatives.
* Eligible organizations and health authorities.

**[Explore the GDHCN Concepts Library](concepts.html)**
