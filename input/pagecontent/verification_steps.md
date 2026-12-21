### Overview

{% include discover-cards.html %}

The WHO Global Digital Health Certification Network (GDHCN) enables participating countries and organizations to verify the authenticity and integrity of digital health certificates issued across jurisdictions.

Here's how it works.

### Behind the scenes: establishing trust

Authorized participants make trusted public keys available through the GDHCN Trust Network Gateway. Verifiers can obtain the relevant trust information through their participating systems.

<div class="gdhcn-flow gdhcn-flow-vertical" markdown="1">
<div class="gdhcn-flow-box" markdown="1">

**Issuer's trusted public key**

</div>
<div class="gdhcn-flow-arrow" aria-hidden="true">&#8594;</div>
<div class="gdhcn-flow-box gdhcn-flow-hub" markdown="1">

**GDHCN Trust Network Gateway**

</div>
<div class="gdhcn-flow-arrow" aria-hidden="true">&#8594;</div>
<div class="gdhcn-flow-box gdhcn-flow-end" markdown="1">

**Verifier's system uses the trusted key**

</div>
</div>

<div class="gdhcn-note" markdown="1">

**Important:** the certificate and the public key follow different paths.

* The traveller presents the certificate directly to the verifier.
* The GDHCN makes trusted public key information available to participating systems.
* WHO does not need to receive or store the traveller's personal health information to support digital signature verification.

</div>

### How digital certificate verification works

**Illustrative example:** a traveller presents a digital vaccination certificate issued in another country.

<div class="gdhcn-steps" markdown="1">
<div class="gdhcn-step" markdown="1">

<span class="gdhcn-icon" aria-hidden="true">🖋️</span>

<strong class="gdhcn-card-title">Step 1. Certificate is issued</strong>

An authorized issuer creates and digitally signs the health certificate.

</div>
<div class="gdhcn-step" markdown="1">

<span class="gdhcn-icon" aria-hidden="true">📱</span>

<strong class="gdhcn-card-title">Step 2. Certificate is presented</strong>

The traveller presents the certificate, for example as a QR code on a phone or printed document.

</div>
<div class="gdhcn-step" markdown="1">

<span class="gdhcn-icon" aria-hidden="true">📷</span>

<strong class="gdhcn-card-title">Step 3. Certificate is scanned</strong>

The verifier's application reads the certificate and identifies the information needed to verify its digital signature.

</div>
<div class="gdhcn-step" markdown="1">

<span class="gdhcn-icon" aria-hidden="true">🔑</span>

<strong class="gdhcn-card-title">Step 4. Digital signature is verified</strong>

The application uses a trusted public key to check the signature and detect alterations.

</div>
<div class="gdhcn-step" markdown="1">

<span class="gdhcn-icon" aria-hidden="true">✅</span>

<strong class="gdhcn-card-title">Step 5. Applicable requirements are assessed</strong>

The verifier applies relevant health, policy and regulatory requirements before determining whether to accept the certificate.

</div>
</div>

### Further information

For more technical information, refer to:

* [GDHCN Trust Network Gateway Architecture](trust_network_gateway_architecture.html)
* [GDHCN Administrative and Operational Framework](GDHCN_Administrative_and_Operational_Framework.pdf)
