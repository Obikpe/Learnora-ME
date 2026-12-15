# Lesson 09 - Ethics, Privacy, Bias and Responsible Use

**Course:** ws_01 | **ID:** ws_01_l09 | **Level:** Beginner | **Prerequisites:** None

## Learning objectives
By the end of this lesson, you should be able to explain why responsible data use matters, recognise personal data and privacy risks, describe bias, and apply a basic review before sharing an analysis or model.

## 1. Why responsibility matters

Data can describe people's behaviour, finances, health, education, location and work. Analysis can help improve services, but it can also expose people, reinforce unfair treatment or cause harm when used carelessly.

Imagine a staff member sends a spreadsheet containing customer names, phone numbers and transaction details to an open group chat. People who do not need the information may see it. The information could be copied, misused or retained after the work is finished.

Another example is a recruitment model trained on historical hiring decisions. If past decisions unfairly excluded qualified applicants, the model may learn patterns that repeat that unfairness.

Responsible data science asks not only “Can we do this?” but also “Should we do this, for what purpose, under what safeguards, and who may be affected?”

## 2. Personal data and privacy

**Personal data** is information relating to an identified or identifiable individual. A person's name, phone number, email address, identification number or a combination of details that can identify them may be personal data.

Some information is especially sensitive and may require additional protections. Health information, for example, should not be treated like an ordinary product category.

Privacy is not simply hiding information. It includes respecting why information was collected, who may access it, how it is used, how long it is kept and the rights of the people concerned.

## 3. Nigeria's data protection framework

The Nigeria Data Protection Act 2023 sets requirements for processing personal data. It is important for learners to understand the principles, but this lesson is an introduction and not legal advice.

Section 24 includes principles that personal data should be processed fairly, lawfully and transparently; collected for specified, explicit and legitimate purposes; limited to what is necessary; kept no longer than necessary; accurate and appropriately secured. Controllers and processors also have duties of care and accountability. [Official Act: https://ndpc.gov.ng/wp-content/uploads/2024/03/Nigeria_Data_Protection_Act_2023.pdf]

Section 25 identifies lawful bases for processing. Consent is one possible basis, but it is not the only one. Other bases include necessity for a contract, legal obligation, vital interests, certain public-interest tasks and legitimate interests subject to the Act's conditions. A team should not assume that consent is required for every processing activity or that legitimate interests automatically permits any use.

Where processing relies on consent, the Act sets conditions for valid consent, including that it must be affirmative and that silence or inactivity does not count as consent. The person must also be informed about withdrawal where consent is the basis.

For a beginner analyst, the practical rule is: do not decide the lawful basis yourself based on guesswork. Ask the organisation's privacy lead or qualified adviser when uncertain. Only use data for an authorised purpose and follow the organisation's instructions.

## 4. Practical privacy safeguards

Before using personal data:
- Understand why it was collected and whether the proposed use is compatible with that purpose.
- Use only the fields needed for the task.
- Remove direct identifiers when they are not needed. This is often called de-identification or masking.
- Restrict access to people who need it.
- Store files only in approved locations.
- Avoid sending raw personal data through public links or informal chat groups.
- Follow retention and secure-deletion procedures.
- Report suspected loss or unauthorised disclosure through the organisation's incident process.

Removing names does not always make data anonymous. A person may still be identifiable from combinations such as location, age, dates and unusual events. Treat pseudonymised or masked records carefully.

## 5. Bias and fairness

**Bias** is a systematic pattern that can distort data, measurement or decisions. Bias can enter before a model is built and can also affect ordinary reports.

Three examples:

1. **Representation bias:** A survey collects responses only from customers in one city, but the organisation uses the result to describe customers nationwide.
2. **Measurement bias:** A company uses the number of complaints as a measure of service quality. People who cannot easily submit complaints may be under-represented.
3. **Historical or label bias:** A model learns from past recruitment decisions that reflect unfair preferences. It may repeat those patterns.

A dataset does not need to contain an explicitly discriminatory field for unfair patterns to appear. Location, education history or other variables may act as proxies for unequal opportunities.

## 6. Evaluate possible harm

Ask who could be affected if the analysis is wrong. Could someone lose access to a service, be wrongly suspected of fraud, receive a poor medical recommendation or be unfairly rejected for a job?

Consider:
- False positives: people are incorrectly flagged.
- False negatives: important cases are missed.
- Unequal error rates: some groups experience more errors than others.
- Lack of explanation: affected people cannot understand or challenge an outcome.
- Lack of human review: an automated result is treated as final even when it should be checked.

The appropriate safeguards depend on the impact and context. High-impact or uncertain uses need specialist review and stronger controls.

## 7. Responsible-use checklist

Before sharing an analysis or model, ask:
1. Is the purpose clear and authorised?
2. Is there an appropriate lawful basis for personal-data processing?
3. Have we collected only what is needed?
4. Are access, storage and sharing appropriately protected?
5. Is the data sufficiently accurate and representative for the conclusion?
6. Who may be harmed by an error?
7. Can a person seek explanation or human review where appropriate?
8. Have we documented limitations and uncertainty?
9. Does the organisation have the right people reviewing this use?

A public dataset is not automatically free of privacy, licence or ethical restrictions. Check its terms and the risk of identifying people.

## 8. Check your understanding
1. What makes information personal data?
2. Why is consent not the only possible lawful basis under the Nigeria Data Protection Act?
3. Give an example of representation bias.
4. Why might removing names not fully anonymise a dataset?
5. What is the difference between a false positive and a false negative?

**Practice activity:** Imagine a school wants to analyse attendance. List the minimum fields needed for a class-level attendance summary. Explain which personal details you would avoid including in a report shared with a broad audience.

## Lesson summary
Responsible data work protects people as well as producing useful analysis. Understand the purpose and lawful basis for personal-data use, minimise what you collect, secure access, check for bias and consider the consequences of errors. Ask qualified privacy or legal specialists when a use is uncertain or high risk.

**Further reading:** Nigeria Data Protection Act 2023, especially sections 24–28 and the relevant guidance from the Nigeria Data Protection Commission.