### Two functions, one network

{% include discover-cards.html %}

The WHO Global Digital Health Certification Network (GDHCN) combines common specifications and shared trust infrastructure to support interoperable digital health certificates and trusted verification across jurisdictions.

<div class="gdhcn-cards gdhcn-cards-2" markdown="1">
<div class="gdhcn-card gdhcn-card-lg" markdown="1">

<span class="gdhcn-icon" aria-hidden="true">📋</span>

<strong class="gdhcn-card-title">Common specifications and requirements</strong>

Supports consistent issuance and verification of digital health certificates.

* **Certificate specifications**: define how certificates are structured and digitally signed.
* **Data standards and terminology**: support consistent interpretation of health information.
* **Business rules**: define requirements for specific Trust Domains and use cases.
* **Implementation guidance**: helps technical teams develop interoperable solutions.

[Explore Trust Domains](trust_domains.html)

</div>
<div class="gdhcn-card gdhcn-card-lg" markdown="1">

<span class="gdhcn-icon" aria-hidden="true">🛡️</span>

<strong class="gdhcn-card-title">Trust infrastructure</strong>

Provides shared mechanisms for establishing trust across participating jurisdictions.

* **Public key exchange**: shares trusted public keys for signature verification.
* **Trust establishment**: helps participants recognize trusted certificate-signing authorities and keys.
* **Federated networks**: supports interoperability between participating national and regional trust infrastructures.
* **Secure verification**: supports signature verification without routing certificate contents through WHO.

[Explore the Trust Network Gateway architecture](trust_network_gateway_architecture.html)

</div>
</div>

### How the two functions work together

Both functions contribute to trusted cross-border verification: the specifications say what a valid certificate looks like, and the trust infrastructure provides the keys to check who signed it.

<div class="gdhcn-merge" markdown="1">
<div class="gdhcn-flow-box" markdown="1">

**Common specifications and requirements**

Standards, certificate requirements and rules

</div>
<div class="gdhcn-flow-box gdhcn-flow-hub" markdown="1">

**Trust infrastructure**

Public keys, trust lists and gateway services

</div>
<div class="gdhcn-merge-arrow" aria-hidden="true">&#8600;</div>
<div class="gdhcn-merge-arrow" aria-hidden="true">&#8601;</div>
<div class="gdhcn-flow-box gdhcn-merge-result" markdown="1">

**Trusted cross-border verification**

</div>
</div>

For additional information, refer to the technical documentation in this guide, starting with [Data Models and Exchange](data_exchange.html).
