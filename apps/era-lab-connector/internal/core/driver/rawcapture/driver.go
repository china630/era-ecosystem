package rawcapture

// Driver stores raw bytes for unknown protocols (Finecare, Boditech, Getein, …).
type Driver struct{}

func (d *Driver) Name() string { return "raw-capture" }
