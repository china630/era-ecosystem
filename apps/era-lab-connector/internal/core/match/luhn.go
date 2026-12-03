package match

import (
	"fmt"
	"strconv"

	"era/lab-connector/internal/core/barcode"
)

func ValidBarcode(s string) bool {
	return barcode.Valid10(s)
}

func LuhnCheckDigit(nine string) string {
	if len(nine) != 9 {
		return ""
	}
	d, err := barcode.LuhnCheckDigit(nine)
	if err != nil {
		return ""
	}
	return nine + strconv.Itoa(d)
}

func NormalizeBarcode(barcodeStr, deviceSampleID string) (string, bool) {
	if ValidBarcode(barcodeStr) {
		return barcodeStr, true
	}
	ds := deviceSampleID
	if len(ds) == 9 {
		ds = LuhnCheckDigit(ds)
	}
	if ValidBarcode(ds) {
		return ds, true
	}
	return barcodeStr, false
}

func FormatCounter(counter int64) (string, error) {
	return barcode.Format10(counter)
}

var ErrInvalid = fmt.Errorf("invalid barcode")
