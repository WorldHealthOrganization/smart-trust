### What is the GDHCN?

<a name="summary"> </a>
<a name="scope"> </a>
<a name="Overview"> </a>

{% include discover-cards.html %}

The WHO Global Digital Health Certification Network (GDHCN) helps participating countries and organizations verify and securely exchange digital health certificates using open standards. For example, a verifier in one jurisdiction can check the digital signature on a certificate issued by a participant in another. The network does not give WHO access to the contents of individual certificates issued by participants.

#### Find your next step

<div class="gdhcn-cards gdhcn-cards-3" markdown="1">
<div class="gdhcn-card" markdown="1">

<strong class="gdhcn-card-title">I work on policy or governance</strong>

Review who can participate, the Terms of Participation and the rules for Trust Domains.

[Read the Administrative and Operational Framework](GDHCN_Administrative_and_Operational_Framework.pdf)

</div>
<div class="gdhcn-card" markdown="1">

<strong class="gdhcn-card-title">I lead a project and want to join</strong>

Participation is voluntary. Learn how to submit a Letter of Application and what your team needs to prepare.

[View the onboarding process](concepts_onboarding.html)

</div>
<div class="gdhcn-card" markdown="1">

<strong class="gdhcn-card-title">I build or operate a system</strong>

Learn how the gateway works and what your technical team needs to prepare for connection.

[Open the technical onboarding checklist](concepts_onboarding_checklist.html)

[View the Trust Network Gateway architecture](trust_network_gateway_architecture.html)

</div>
</div>

#### How a certificate is verified

<div class="gdhcn-figure">
<figure>
{% include verification-flow.svg %}
<figcaption>The certificate and the public key reach the verifier by two different paths</figcaption>
</figure>
</div>

The holder presents the certificate to the verifier, and the Trust Network Gateway makes the issuer's public key available. The certificate itself does not pass through the gateway.

1. **Issuer**: a participating organization issues and digitally signs a health certificate.
2. **Certificate**: the holder presents the certificate to the verifier when needed.
3. **Trust Network Gateway**: participants make public keys available through the gateway so verifiers can check certificate signatures.
4. **Verifier**: the verifier uses the issuer's public key to check the certificate's signature and applies the rules relevant to the use case.

{% if page.lang and page.lang != "en" %}{% assign game_lang = "?lang=" | append: page.lang %}{% endif %}

#### See practical examples

<div class="gdhcn-cards gdhcn-cards-2" markdown="1">
<div class="gdhcn-card" markdown="1">

<span class="gdhcn-label">Demonstrator</span>

<strong class="gdhcn-card-title">[Cross-country immunization demonstration](https://worldhealthorganization.github.io/smart-trust-demo/)</strong>

Follow four journeys showing how people and systems interact in a cross-border immunization scenario.

</div>
<div class="gdhcn-card" markdown="1">

<span class="gdhcn-label">Implementation guide</span>

<strong class="gdhcn-card-title">[GDHCN Personal Health Wallet](https://litlfred.github.io/smart-trust-phw/)</strong>

Explore the specifications for using a personal health wallet in the GDHCN trust network.

</div>
<div class="gdhcn-card" markdown="1">

<span class="gdhcn-label">Implementation guide</span>

<strong class="gdhcn-card-title">[SMART Verifiable IPS for Pilgrimage](https://worldhealthorganization.github.io/smart-ips-pilgrimage/)</strong>

Explore how a verifiable International Patient Summary can support continuity of care during Hajj and other pilgrimages.

</div>
<div class="gdhcn-card" markdown="1">

<span class="gdhcn-label">Implementation guide</span>

<strong class="gdhcn-card-title">[Pan-American Highway for Digital Health (PH4H)](https://worldhealthorganization.github.io/smart-ph4h/)</strong>

Explore digital health use cases in the Americas.

</div>
<div class="gdhcn-card" markdown="1">

<span class="gdhcn-label">Interactive simulation</span>

<strong class="gdhcn-card-title">[GDHCN onboarding game](https://worldhealthorganization.github.io/smart-trust/en/cat-harness/apps/onboarding-game/{{game_lang}})</strong>

Take the role of a country team and work through the steps to join the GDHCN, one decision at a time.

</div>
</div>

#### Background &amp; Purpose
<a name="Background"> </a>
    
    
<p>
      In response to COVID-19, Governments and organizations across the world have developed and adopted standards and technologies to create, present, and verify digital vaccination and test credentials. However, a global technical framework to enable convenient use and interoperability of these credentials between systems – while also allowing domestic autonomy over their use – does not exist yet and is critically needed.      
    </p>

    
<p>
      The WHO Global Digital Health Certification Network is a collection of components that are used to verify interoperable digital health documents or certificates.  This system of comprised of three main features:
    </p>

    
<ul>
      <li>A collection of well defined digital health documents that are issued and verified by members of the GDHCN </li>
      <li>A Public Key Infrastructure (PKI) that is used for the publishing and distribution of public keys used for verification of digital signatures of the digital health documents.
      </li>

      <li>A Knowledge Library used to maintain metadata including terminology codings, product codes and business rules that are used to provide semantic interoperability of these digital health documents</li></ul>



    
    
<p>In addition to verifying and validating COVID-19 certificates, a global digital health trust network such as the GDHCN can:</p>

    
<ul class="">
        <li>Establish trust of digitally signed clinical algorithms published by WHO through the SMART Guidelines work.</li>
        <li>Allow for a global product catalogue of trusted medical products and devices.</li>
        <li>Ensure information about a patient can be accessed and trusted regardless of one is in the world.</li>
        <li>Support health systems resiliency to address future outbreaks in a world.</li>
        <li>Empower individuals to manage their own health and well-being.</li>
    </ul>


    
<p>The interoperable exchange of health information in a trusted environment is a complex task with an increasingly large number of stakeholders (e.g. public health agencies, accredited labs, border control organizations, institutions authorized to verify) that need to ensure that data is transferred safely and securely, that the health content is interoperable, and that information is understandable and actionable. This guide details how to utilize a global technical framework to allow interoperability of health credentials between
systems, while preserving domestic autonomy over their use. </p>


    
<p>Achieving global interoperability of health certificates does not require that all jurisdictions use the same standard. Interoperability can also be achieved when there are pre-arranged mechanisms in place so that certificates issued by one jurisdiction are accepted in another. A number of services and technical artifacts have been developed to address particular criteria for establishing interoperability and a system of trust including:</p>

    
<ul class="">
        <li>Data models, transformations and vocabulary definitions that allow exchange of health data between various standards formats, preserving a jurisdiction's autonomy regarding domestic processes while allowing re-issuance and mutual recognition of credentials between jurisdictions</li>
        <li>Standard specifications for exchanging public keys between various networks for verifying digital signatures on health credentials</li>
        <li>A global trust registry and federated public key infrastructure solution that provides technical interoperability and technical governance between regional trust networks</li>
        <li>Workflows for creating, sharing and executing business rules that evaluate public health policies against health data for cross-border or port of entry requirements</li>
        <li>Open source tools and technical guidance to reduce the burden of implementing the technical infrastructure to participate in the federated trust network, including open source trust network infrastructure for jurisdictions to implement their own regional trust networks</li>
    </ul>

    
##### Circular letter to Member States
On Friday, September 29, 2023, WHO’s Director General sent a circular letter to all Member States encouraging participation in the GDHCN.

* <a href="C.L.38.2023%20(Global%20Digital%20Health%20Certification%20Network)%20Arabic.pdf">C.L.38.2023 (Global Digital Health Certification Network) - Arabic</a>
* <a href="C.L.38.2023%20(Global%20Digital%20Health%20Certification%20Network)%20Chinese.pdf">C.L.38.2023 (Global Digital Health Certification Network) - Chinese</a>
* <a href="C.L.38.2023%20(Global%20Digital%20Health%20Certification%20Network)%20English.pdf">C.L.38.2023 (Global Digital Health Certification Network) - English</a>
* <a href="C.L.38.2023%20(Global%20Digital%20Health%20Certification%20Network)%20French.pdf">C.L.38.2023 (Global Digital Health Certification Network) - French</a>
* <a href="C.L.38.2023%20(Global%20Digital%20Health%20Certification%20Network)%20Russian.pdf">C.L.38.2023 (Global Digital Health Certification Network) - Russian</a>
* <a href="C.L.38.2023%20(Global%20Digital%20Health%20Certification%20Network)%20Spanish.pdf">C.L.38.2023 (Global Digital Health Certification Network) - Spanish</a>

#### Audience
<a name="Audience"> </a>

    
<p>This guide describes expected workflows for potential actors in a trust ecosystem, namely:</p>

    
<ul class="">
        <li>Issuers that provide verifiable health credentials to individuals,</li>
        <li>Verifiers that consume verifiable health credentials provided by individuals, and</li>
        <li>Trust Networks that establish trust relationships and policies between issuers and verifiers.</li>
    </ul>

    
<p>The audience for this guide includes decision makers, analysts and technical assets at potential individual issuers,
existing trust networks or potential verifiers who may participate in the federated trust network. Stakeholders include Member States, regional networks, and standards development organizations.</p>





  
#### Participants
 
<a name="participants"> </a>


<div style="display:block">
<figure>
{% include participant_engagement.svg %}
<figcaption>Trust Network Participants</figcaption>

</figure></div>

  
<br/>

  
#### Available Trust Domains


<p>The codes for the GDHCN Trust Domains are contained in the <a href="ValueSet-Domains.html">GDHCN Trust Domain Value Set</a> and are described in more detail <a href="trust_domains.html">here</a>.

</p>  
  
#### Ethical Considerations and Data Protection Principles

  
<p>As with any digital solution, there are ethical considerations, such as potential impacts on equity and on equitable access, and data protection principles that need to inform the design of the technical specifications, as well as provide guidance on how resulting solutions can be ethically implemented. The following <a href="ethical_principles.html">page</a> discusses some key ethical considerations and data protection principles that Member States are encouraged to – and, where they have legal obligations, must – include in their respective deployments of digital solutions. These ethical considerations and data protection principles have also informed the design criteria for WHO’s SMART Guidelines and for the utilization of the WHO’s Global Digital Health Certification Network. </p>

  
    
  
  
<a name="feedback"> </a>

  {% include feedback.md %}

  
#### Community
  
<a name="Community"/>


<p>Sign up on <a href="https://chat.fhir.org/">chat.fhir.org</a> community and follow the stream who-smart-guidelines for questions, queries and chats related to WHO SMART Guidelines</p>
<a href="https://chat.fhir.org/">chat.fhir.org</a>
<p>WHO also hosts weekly calls on authoring and implementing WHO SMART Guidelines where participation is welcome. Please send an email at <a href="mailto:gdhcn-support@who.int?subject = SMART Trust FHIR IG">gdhcn-support@who.int</a> in order to get invited.</p>
<a href="mailto:gdhcn-support@who.int?subject = SMART Trust FHIR IG">gdhcn-support@who.int</a>
