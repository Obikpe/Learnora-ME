# Lesson 03 - Types of Data: Structured, Semi-Structured and Unstructured

**Course:** ws_01 | **ID:** ws_01_l03 | **Level:** Beginner | **Prerequisites:** None

## Learning objectives
By the end of this lesson, you should be able to explain dataset, record, field and value; distinguish three broad data structures; identify examples; and explain why structure affects storage and analysis.

## 1. How data is organised

A **dataset** is a collection of related data. It might contain sales, school attendance, hospital visits or weather observations.

In a table, a **row** usually represents one record or observation, a **column** represents a field or attribute, and a **value** is the entry stored in a particular cell.

| Sale ID | Date | Product | Quantity | Amount |
|---|---|---|---:|---:|
| S001 | 03/04/2026 | Rice | 2 | ₦8,000 |
| S002 | 03/04/2026 | Beans | 1 | ₦2,500 |
| S003 | 04/04/2026 | Rice | 1 | ₦4,000 |

Each row represents a sale. Product is a field; Rice is a value. A dataset's structure describes how its information is organised. Three useful broad categories are structured, semi-structured and unstructured data. Real systems can combine these categories.

## 2. Structured data

**Structured data is organised according to a defined format or schema.** A schema describes the fields, expected data types and sometimes rules that records should follow.

A spreadsheet or relational database table is a familiar example. Each row follows the same column structure.

Examples include sales transactions with sale date, product code, quantity and amount; student records with student number, class and attendance date; and inventory records with product code and available quantity.

Structured data is often convenient to filter, sort, group and calculate. Spreadsheet software, SQL databases and data-analysis libraries can work with it.

Structured does not mean correct. A table can contain missing values, duplicate transactions, wrong dates, inconsistent product names or inaccurate amounts. A well-organised table can still be poor-quality data.

## 3. Semi-structured data

**Semi-structured data has identifiable organisation, labels or markers, but does not always follow one rigid table layout.**

A common example is JSON, a format used to exchange information between applications:

    {
      "order_id": "A104",
      "customer": {"name": "Tola", "city": "Ibadan"},
      "items": [
        {"product": "Rice", "quantity": 2},
        {"product": "Beans", "quantity": 1}
      ]
    }

Labels such as order_id, customer and items help explain what the values represent. The nested items list can contain a different number of products for each order.

Other examples include XML documents, application logs, emails with headers and body text, and API responses containing nested objects or lists.

To analyse semi-structured data, a person or program often **parses** it. Parsing means reading the structure and extracting the parts needed for a task. Those parts can then be transformed into tables or analysed in their original form.

## 4. Unstructured data

**Unstructured data does not arrive in a consistent row-and-column format with a fixed schema for all its content.**

Examples include a photograph of a damaged product, a recorded customer voice note, a traffic video, a paragraph in a complaint or a scanned handwritten form.

Unstructured does not mean meaningless or completely without organisation. A photograph has pixels and metadata; a video has frames and timing; a document has words and paragraphs. The term means that the information is not already arranged as a conventional table with common fields.

Unstructured data can be reviewed by people or processed with different methods:
- A person can read a complaint and categorise it.
- Search software can find particular words in text.
- Speech recognition can convert audio into text.
- Image-processing methods can identify objects in photographs.
- Sampling can help people inspect a large collection.

Artificial intelligence is not required for every unstructured-data task. Choose a method based on the question, volume, accuracy needs, cost and privacy risks.

## 5. Compare the three types

| Type | Organisation | Example | Possible starting tools |
|---|---|---|---|
| Structured | Consistent fields and records | Sales table | Excel, SQL, Python |
| Semi-structured | Labels or nested fields; flexible structure | JSON response | JSON parser, Python |
| Unstructured | Not arranged in a common tabular schema | Voice note or photograph | Human review, search, audio or image tools |

These are broad categories, not a ranking. One type is not automatically more valuable than another.

## 6. One business can use all three

Imagine a delivery company investigating complaints about damaged parcels.

1. Structured data may include delivery ID, route, date and complaint category.
2. Semi-structured data may include application logs with event names, timestamps and optional fields.
3. Unstructured data may include photographs and written complaint messages.

If the question is which routes have the highest recorded complaint rate, structured delivery records may be enough. If the question is what kinds of damage customers report, complaint text and photographs may also be relevant.

Check whether records can be linked correctly, whether complaints are recorded consistently and whether the organisation is authorised to use the material. Collecting more data is not automatically better.

## 7. Data structure, file format and data source

These terms are related but different:
- **Structure:** how information is organised, such as structured or semi-structured.
- **File format:** how information is stored, such as CSV, XLSX, JSON, PDF, JPEG or MP4.
- **Source:** where information came from, such as a point-of-sale system, survey, sensor or public dataset.

A CSV file is commonly used for structured tabular data. A PDF may contain selectable text, scanned images or both. A file extension alone does not tell you whether the contents are accurate or easy to analyse.

## 8. A simple data-quality check

Before analysing a dataset, ask: What does one row represent? What does each field mean? What units are used? Are dates consistent? Are values missing, duplicated or impossible? Who created the data and why? Are you authorised to use it?

These questions apply to all data structures.

## 9. Check your understanding
1. A spreadsheet with one row per sale is which broad data category?
2. Why is a JSON order response usually semi-structured?
3. Is a customer voice note impossible to analyse without AI? Explain.
4. What is the difference between a data source and a file format?
5. Why might a scanned handwritten form be harder to analyse than a clean table?

**Practice activity:** Find five examples of data you encounter in everyday life. Identify the likely structure, source and one question each might help answer. Do not upload or share private information.

## Lesson summary
Structured data follows defined fields, semi-structured data uses labels or flexible organisation, and unstructured data is not already arranged in a common tabular schema. All can be useful. The business question determines which data is needed and which tools are appropriate. Structure does not guarantee quality.