// Opis baze za prevod sadržaja (src/lib/i18n/content.ts).
// TRANSLATED: polja koja imaju prevod u kolonama <polje>En i <polje>Sl.
// RELATIONS: veze između modela (polje → model), da bi se prevodi našli i u ugnježdenim upitima.
// RELATIONS se proverava testom (content-schema.test.ts) prema prisma/schema.prisma:
// ako test padne posle izmene šeme, prepiši ovde ono što test ispiše.
export const TRANSLATED: Record<string, readonly string[]> = {
  Brand: ["description"],
  Category: ["name", "description"],
  ProductModel: ["name", "description"],
  AttributeDefinition: ["label"],
  DocumentType: ["name"],
  Document: ["title", "description"],
  SparePart: ["name", "description"],
  Drawing: ["title"],
  ServiceInfo: ["title", "summary"],
  HomeSlide: ["title", "text", "tag", "body"],
};

export const RELATIONS: Record<string, Record<string, string>> = {
  Country: { users: "User", webshops: "Webshop" },
  User: { country: "Country", approvedBy: "User", approved: "User", sessions: "Session", auditLogs: "AuditLog", uploadedFiles: "StoredFile", productsCreated: "ProductModel", productsUpdated: "ProductModel", documentsCreated: "Document", documentsUpdated: "Document", documentVersions: "DocumentVersion", partsCreated: "SparePart", partsUpdated: "SparePart", favorites: "Favorite", recentlyViewed: "RecentlyViewed", serviceInfosCreated: "ServiceInfo", serviceInfosUpdated: "ServiceInfo", notificationsCreated: "Notification", emailDeliveries: "EmailDelivery", feedback: "Feedback", feedbackResolved: "Feedback" },
  Session: { user: "User" },
  AuditLog: { actor: "User" },
  Brand: { logo: "StoredFile", categories: "Category", products: "ProductModel", serviceInfos: "ServiceInfo" },
  Category: { brand: "Brand", parent: "Category", children: "Category", image: "StoredFile", productLinks: "ProductCategoryLink", attributes: "AttributeDefinition" },
  ProductModel: { brand: "Brand", coverFile: "StoredFile", createdBy: "User", updatedBy: "User", categoryLinks: "ProductCategoryLink", revisions: "ProductRevision", documentLinks: "DocumentLink", images: "ProductImage", attributeValues: "AttributeValue", parts: "ProductPart", drawings: "Drawing", favorites: "Favorite", viewedBy: "RecentlyViewed", serviceInfoLinks: "ServiceInfoLink", compatibleParts: "PartCompatibility", feedback: "Feedback" },
  ProductCategoryLink: { productModel: "ProductModel", category: "Category" },
  ProductRevision: { productModel: "ProductModel", documentLinks: "DocumentLink", productParts: "ProductPart", drawings: "Drawing", serviceInfoLinks: "ServiceInfoLink" },
  StoredFile: { uploadedBy: "User", productImages: "ProductImage", brandLogos: "Brand", categoryImages: "Category", documentVersions: "DocumentVersion", productCovers: "ProductModel", partImages: "SparePart", drawingSvgs: "Drawing", serviceInfos: "ServiceInfo", homeSlides: "HomeSlide", homeSlideImages: "HomeSlideImage", homeHeroes: "HomeSettings", feedbackImages: "FeedbackImage" },
  ProductImage: { productModel: "ProductModel", file: "StoredFile" },
  AttributeDefinition: { category: "Category", values: "AttributeValue" },
  AttributeValue: { productModel: "ProductModel", attributeDefinition: "AttributeDefinition" },
  DocumentType: { documents: "Document" },
  Document: { type: "DocumentType", createdBy: "User", updatedBy: "User", versions: "DocumentVersion", links: "DocumentLink" },
  DocumentVersion: { document: "Document", file: "StoredFile", uploadedBy: "User", notification: "Notification" },
  DocumentLink: { document: "Document", productModel: "ProductModel", productRevision: "ProductRevision" },
  SparePart: { imageFile: "StoredFile", replacedBy: "SparePart", replaces: "SparePart", createdBy: "User", updatedBy: "User", productParts: "ProductPart", webshopLinks: "PartWebshopLink", compatibleProducts: "PartCompatibility" },
  PartCompatibility: { part: "SparePart", productModel: "ProductModel" },
  ProductPart: { productModel: "ProductModel", part: "SparePart", productRevision: "ProductRevision", drawing: "Drawing" },
  Drawing: { productModel: "ProductModel", productRevision: "ProductRevision", svgFile: "StoredFile", parts: "ProductPart" },
  Favorite: { user: "User", productModel: "ProductModel" },
  RecentlyViewed: { user: "User", productModel: "ProductModel" },
  Webshop: { countries: "Country", links: "PartWebshopLink" },
  PartWebshopLink: { part: "SparePart", webshop: "Webshop" },
  ServiceInfo: { brand: "Brand", file: "StoredFile", createdBy: "User", updatedBy: "User", links: "ServiceInfoLink", notification: "Notification" },
  ServiceInfoLink: { serviceInfo: "ServiceInfo", productModel: "ProductModel", productRevision: "ProductRevision" },
  Notification: { serviceInfo: "ServiceInfo", documentVersion: "DocumentVersion", createdBy: "User", emails: "EmailDelivery" },
  EmailDelivery: { notification: "Notification", user: "User" },
  Feedback: { user: "User", resolvedBy: "User", productModel: "ProductModel", images: "FeedbackImage" },
  FeedbackImage: { feedback: "Feedback", file: "StoredFile" },
  HomeSlide: { image: "StoredFile", images: "HomeSlideImage" },
  HomeSlideImage: { homeSlide: "HomeSlide", file: "StoredFile" },
  HomeSettings: { heroImage: "StoredFile" },
};
