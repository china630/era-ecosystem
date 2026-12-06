import { categoryOfProcedure } from "@/domain/reports/bonus-compute";

describe("bonus categoryOfProcedure", () => {
  it("maps common Nafta physio SKUs that used to fall through as null", () => {
    expect(categoryOfProcedure("SVC-OZONTERAPIYA", "Ozonterapiya")).toBe("physio");
    expect(categoryOfProcedure("SVC-INQALYASIYA", "İnqalyasiya")).toBe("physio");
    expect(categoryOfProcedure("SVC-DARSONVAL", "Дарсонваль")).toBe("physio");
    expect(categoryOfProcedure("SVC-MAQNITOTERAPIYA", "Maqnitoterapiya (Düz)")).toBe("physio");
    expect(categoryOfProcedure("SVC-ELEKTRO-TERAPIYA", "Электротерапия")).toBe("physio");
  });

  it("keeps massage and lab lanes", () => {
    expect(categoryOfProcedure("SVC-KLASSIK-MASSAJ", "Klasik massaj")).toBe("massage");
    expect(categoryOfProcedure("LAB-CBC", "CBC")).toBe("lab");
  });
});
